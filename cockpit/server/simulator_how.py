"""How you trade, setups and families (docs/simulator-design.md, How you trade, How a setup and a family are made).

A submitted trade's story is read by Claude into six parts ("Kept from this day"), which he fixes. His days are read into
lines in his words, each resting on the trades and passes it names, which he keeps or drops and corrects. At three alike
trades a setup is proposed, which he names or declines. Two named setups of one idea are proposed as a family. A trade
points to one setup, to a new one, or is not his way. Claude proposes, he confirms: every proposal is checked here (three
trades at least, ids that exist, nothing over his words), and nothing Claude judged enters a number. The counts are his:
the trades he pointed, the evidence of the lines he kept.

The events are folded into the course by `fold` (simulator_courses._fold_one hands them over). The routes are `route` (the
simulation's own: /how, /lines, /setups, /families) and `position` (a trade's: read, kept, point)."""

import re

import claude_runner
import simulator_courses as C
import simulator_rounds as S
from http_utils import HttpError

PARTS = ("context", "point of interest", "entry", "stop", "target", "invalidation")
OPEN = ("side", "window", "timeframe")  # what a family leaves open
EVENTS = (
    "trade.read",  # Claude's reading of a trade's story into the six parts
    "trade.kept",  # his own six parts for a trade (Fix this): the earlier ones are kept
    "trade.pointed",  # a trade pointed to a setup, to a new setup, or not his way
    "how.read",  # his days read: the request, its proposals follow
    "line.proposed",
    "line.rested",
    "line.kept",
    "line.dropped",
    "line.corrected",
    "setup.proposed",
    "setup.named",
    "setup.declined",
    "setup.renamed",
    "setup.merged",
    "setup.settled",
    "setup.moved",  # a named setup into a family, or out of it
    "family.proposed",
    "family.named",
    "family.declined",
)
WORDS_MAX = 300
NAME_MAX = 40

# the layers of a day's chart and the words that name each (his words, any case): a layer none of his words name was never
# one of his reasons. The names are the New simulation form's (web/simulator-view.js)
LAYERS = (
    (
        "Nexus table",
        ("direction_table",),
        ("nexus table", "the table", "direction table"),
    ),
    (
        "Structure",
        ("structure", "choch_bos"),
        (
            "structure",
            "choch",
            "bos",
            "break of",
            "higher high",
            "higher highs",
            "higher low",
            "higher lows",
            "lower high",
            "lower highs",
            "lower low",
            "lower lows",
            "trend",
            "swing high",
            "swing highs",
            "swing low",
            "swing lows",
        ),
    ),
    ("EMA channel", ("ema",), ("ema", "moving average", "the channel")),
    (
        "Fair value gaps",
        (
            "fvg",
            "fvgs",
        ),
        ("gap", "gaps", "fvg", "fair value", "imbalance"),
    ),
    (
        "Liquidity swings",
        ("liquidity_swings",),
        (
            "liquidity",
            "sweep",
            "sweeps",
            "swept",
            "stop hunt",
            "stop hunts",
            "equal high",
            "equal highs",
            "equal low",
        ),
    ),
    (
        "Sessions",
        ("sessions", "previous_levels", "equal_levels"),
        (
            "asia",
            "london",
            "new york",
            "ny am",
            "ny pm",
            "session",
            "sessions",
            "killzone",
            "killzones",
            "previous day",
            "the day's high",
            "the day's low",
            "weekly high",
            "weekly low",
        ),
    ),
    ("RSI", ("rsi",), ("rsi", "divergence", "divergences")),
    ("S/R channels", ("sr_channels",), ("s/r", "support", "resistance")),
    ("Volume", ("volume",), ("volume",)),
)


# ---------------------------------------------------------------- the fold
def _blank(c):
    for k in ("lines", "setups", "families"):
        c.setdefault(k, {})
    return c


def _pos(c, d):
    r = (c.get("rounds") or {}).get(d.get("round"))
    return r, (S.position_of(r, d) if r else None)


def _clean_parts(parts):
    """The six parts as stored, or None when they are not six words of 1 to 300 characters."""
    if not isinstance(parts, dict) or set(parts) != set(PARTS):
        return None
    out = {}
    for k in PARTS:
        v = parts[k]
        if not isinstance(v, str) or not 1 <= len(v.strip()) <= WORDS_MAX:
            return None
        out[k] = v.strip()
    return out


def _id(x, prefix):
    return isinstance(x, str) and re.fullmatch(prefix + r"\d{1,9}", x) is not None


def _ids(xs, prefix):
    return xs is None or (isinstance(xs, list) and all(_id(x, prefix) for x in xs))


def _words(w):
    return isinstance(w, str) and 1 <= len(w.strip()) <= WORDS_MAX


def fold(c, e):
    """One event of this module on the course. A value that would not pass the API is passed over, never a broken course."""
    _blank(c)
    t, d = e["type"], e["data"]
    if c["status"] != "locked":
        return c
    if t == "trade.read" or t == "trade.kept":
        r, pos = _pos(c, d)
        parts = _clean_parts(d.get("parts"))
        if not pos or not parts or not pos.get("submitted"):
            return c
        kept = pos.get("kept")
        if t == "trade.read" and kept and kept["by"] == "him":
            return c  # his own parts are never written over by a reading
        if kept:
            pos.setdefault("kept_earlier", []).append(
                {"parts": kept["parts"], "by": kept["by"], "until": e["berlin"]}
            )
        pos["kept"] = {
            "parts": parts,
            "by": "claude" if t == "trade.read" else "him",
            "at": e["berlin"],
            "n": e["n"],
        }
    elif t == "trade.pointed":
        r, pos = _pos(c, d)
        to = d.get("to")
        named = to in c["setups"] and c["setups"][to]["status"] == "named"
        if (
            not pos
            or not pos.get("submitted")
            or not (named or to in ("new", "not-mine"))
            or pos.get("setup") == to  # already there: no later trade of it
        ):
            return c
        pos["setup"], pos["pointed_n"], pos["pointed_by"] = to, e["n"], "him"
    elif t == "how.read":
        c["read_at"] = e["berlin"]
    elif t == "line.proposed":
        if (
            not _id(d.get("id"), "l")
            or d.get("part") not in PARTS
            or not _words(d.get("words"))
            or not _ids(d.get("trades"), "p")
            or not _ids(d.get("passes"), "r")
            or d["id"] in c["lines"]
        ):
            return c
        c["lines"][d["id"]] = {
            "id": d["id"],
            "part": d["part"],
            "words": d["words"],
            "status": "proposed",
            "trades": list(d.get("trades") or []),
            "passes": list(d.get("passes") or []),
            "at": e["berlin"],
            "changed": e["berlin"],
            "changed_n": e["n"],
            "earlier": [],
        }
    elif t == "line.rested":
        # a later reading found more of his trades or passes the line rests on: its words stay, its evidence grows
        x = c["lines"].get(d.get("id"))
        if not x or not _ids(d.get("trades"), "p") or not _ids(d.get("passes"), "r"):
            return c
        x["trades"] += [t_ for t_ in d.get("trades") or [] if t_ not in x["trades"]]
        x["passes"] += [r_ for r_ in d.get("passes") or [] if r_ not in x["passes"]]
    elif t in ("line.kept", "line.dropped"):
        x = c["lines"].get(d.get("id"))
        if not x:
            return c
        x["status"] = "kept" if t == "line.kept" else "dropped"
        x["changed"], x["changed_n"] = e["berlin"], e["n"]
    elif t == "line.corrected":
        x = c["lines"].get(d.get("id"))
        w = d.get("words")
        if (
            not x
            or x["status"] != "kept"
            or not isinstance(w, str)
            or not 1 <= len(w.strip()) <= WORDS_MAX
        ):
            return c
        x["earlier"].append({"words": x["words"], "until": e["berlin"]})
        x["words"], x["changed"], x["changed_n"] = w.strip(), e["berlin"], e["n"]
    elif t == "setup.proposed":
        if (
            not _id(d.get("id"), "s")
            or not _ids(d.get("trades"), "p")
            or len(d["trades"]) < 3
            or not isinstance(d.get("varies") or [], list)
            or d["id"] in c["setups"]
        ):
            return c
        c["setups"][d["id"]] = {
            "id": d["id"],
            "status": "proposed",
            "name": None,
            "side": d.get("side"),
            "proposed": list(d.get("trades") or []),
            "varies": list(d.get("varies") or []),
            "at": e["berlin"],
            "named_n": None,
            "settled_n": None,
            "family": None,
            "earlier": [],
        }
    elif t == "setup.named":
        s = c["setups"].get(d.get("id"))
        if not s or s["status"] != "proposed" or not isinstance(d.get("name"), str):
            return c
        s["status"], s["name"], s["named_n"] = "named", d["name"], e["n"]
        for rid, r in (c.get("rounds") or {}).items():
            for p in r.get("positions") or []:
                if p["id"] in s["proposed"] and p.get("setup") in (None, "new"):
                    # the trades alike: the setup's first trades, never a later one
                    p["setup"], p["pointed_n"], p["pointed_by"] = (
                        s["id"],
                        e["n"],
                        "named",
                    )
    elif t == "setup.declined":
        s = c["setups"].get(d.get("id"))
        if s and s["status"] == "proposed":
            s["status"] = "declined"
    elif t == "setup.renamed":
        s = c["setups"].get(d.get("id"))
        if s and s["status"] == "named" and isinstance(d.get("name"), str):
            s["earlier"].append({"name": s["name"], "until": e["berlin"]})
            s["name"] = d["name"]
    elif t == "setup.merged":
        s, into = c["setups"].get(d.get("id")), c["setups"].get(d.get("into"))
        if (
            not s
            or not into
            or s is into
            or s["status"] != "named"
            or into["status"] != "named"
        ):
            return c
        s["status"], s["into"] = "merged", into["id"]
        for r in (c.get("rounds") or {}).values():
            for p in r.get("positions") or []:
                if p.get("setup") == s["id"]:
                    # moved by the merge, never a later trade of the setup it goes into
                    p["setup"], p["pointed_n"], p["pointed_by"] = (
                        into["id"],
                        e["n"],
                        "merge",
                    )
    elif t == "setup.settled":
        s = c["setups"].get(d.get("id"))
        if s and s["status"] == "named":
            s["settled_n"] = e["n"]
    elif t == "setup.moved":
        s, f = c["setups"].get(d.get("id")), c["families"].get(d.get("family"))
        if (
            s
            and s["status"] == "named"
            and (d.get("family") is None or (f and f["status"] == "named"))
        ):
            s["family"] = d.get("family")
            if d.get("family"):
                s.setdefault("families_ever", []).append(
                    d["family"]
                )  # a family keeps the tries of every setup ever under it
    elif t == "family.proposed":
        if (
            not _id(d.get("id"), "f")
            or not _ids(d.get("setups"), "s")
            or len(d["setups"]) < 2
            or d.get("open") not in OPEN
            or d["id"] in c["families"]
        ):
            return c
        c["families"][d["id"]] = {
            "id": d["id"],
            "status": "proposed",
            "name": None,
            "setups": list(d.get("setups") or []),
            "open": d["open"],
            "line": d.get("line") or "",
            "at": e["berlin"],
        }
    elif t == "family.named":
        f = c["families"].get(d.get("id"))
        if not f or f["status"] != "proposed" or not isinstance(d.get("name"), str):
            return c
        f["status"], f["name"] = "named", d["name"]
        for sid in f["setups"]:
            s = c["setups"].get(sid)
            if s and s["status"] == "named" and not s["family"]:
                s["family"] = f[
                    "id"
                ]  # a setup he already placed in a family stays there
                s.setdefault("families_ever", []).append(f["id"])
    elif t == "family.declined":
        f = c["families"].get(d.get("id"))
        if f and f["status"] == "proposed":
            f["status"] = "declined"
    return c


# ---------------------------------------------------------------- what the page is given
def _trades(c):
    """Every submitted trade of his with a story: (round id, round, position), in the order they were placed."""
    out = []
    for rid, r in sorted((c.get("rounds") or {}).items(), key=lambda x: int(x[0][1:])):
        for p in r.get("positions") or []:
            if p.get("submitted") and _story(p):
                out.append((rid, r, p))
    return out


def _story(p):
    return [
        x["words"]
        for x in (p.get("lesson") or {}).get("said") or []
        if x["by"] == "him"
    ]


def _pos_by_id(c, pid):
    return next(
        (
            p
            for r in (c.get("rounds") or {}).values()
            for p in r.get("positions") or []
            if p["id"] == pid
        ),
        None,
    )


def _passes(c):
    return {
        rid: r
        for rid, r in (c.get("rounds") or {}).items()
        if r.get("status") == "done" and r.get("pass")
    }


def _drawn(r, p):
    """He drew on that day before he placed this trade."""
    at = p.get("from", p["at"])
    return any(
        isinstance(x, dict)
        and x.get("at") is not None
        and x["at"] <= at
        and x.get("tool") not in ("long", "short")
        for x in r.get("drawings") or []
    )


def view(c):
    """How you trade as the page shows it: the lines with their evidence, the setups with their trades and lines, the
    families, the trades that fit no setup, those waiting for a new setup, and what was never one of his reasons."""
    _blank(c)
    trades = {p["id"]: (rid, r, p) for rid, r, p in _trades(c)}
    mine = {pid for pid, (_, _, p) in trades.items() if p.get("setup") != "not-mine"}
    passes = _passes(c)
    lines = []
    for x in sorted(c["lines"].values(), key=lambda y: int(y["id"][1:])):
        ev = [t for t in x["trades"] if t in mine]
        lines.append(
            {
                "id": x["id"],
                "part": x["part"],
                "words": x["words"],
                "status": x["status"],
                "trades": len(ev),
                "passes": len([r for r in x["passes"] if r in passes]),
                "drawn": len([t for t in ev if _drawn(trades[t][1], trades[t][2])]),
                "changed": x["changed"],
                "earlier": x["earlier"],
                "rests": ev,
            }
        )
    kept = [x for x in c["lines"].values() if x["status"] == "kept"]

    def trade_of(pid):
        rid, r, p = trades[pid]
        kept = (p.get("kept") or {}).get("parts")
        return {
            "id": pid,
            "round": rid,
            "day": r.get("n"),
            "side": p["side"],
            "parts": kept,
        }  # side by side on the page

    setups = []
    for s in sorted(c["setups"].values(), key=lambda y: int(y["id"][1:])):
        now = (
            [pid for pid in trades if trades[pid][2].get("setup") == s["id"]]
            if s["status"] == "named"
            else [t for t in s["proposed"] if t in trades]
        )

        def covers(group):
            return [
                x
                for x in kept
                if group and set(group) <= set(t for t in x["trades"] if t in mine)
            ]

        own = covers(now)
        changed_n = max([s["named_n"] or 0] + [x["changed_n"] for x in own])
        settled = bool(s["settled_n"] and s["settled_n"] > changed_n)
        # its lines settle: the last two trades he pointed to it add nothing new. Every kept line of its other trades holds
        # for them too, and none changed since. A trade the naming or a merge put there is never a later one
        his = sorted(
            [t for t in now if trades[t][2].get("pointed_by") == "him"],
            key=lambda t: trades[t][2]["pointed_n"],
        )[-2:]
        base = covers([t for t in now if t not in his])
        since = max([s["named_n"] or 0] + [x["changed_n"] for x in base])
        settle = (
            s["status"] == "named"
            and not settled
            and len(his) == 2
            and bool(base)
            and all(trades[t][2]["pointed_n"] > since for t in his)
            and all(set(his) <= set(x["trades"]) for x in base)
        )
        setups.append(
            {
                "id": s["id"],
                "status": s["status"],
                "name": s["name"],
                "side": s["side"],
                "varies": s["varies"],
                "trades": now,
                "list": [trade_of(t) for t in now],
                "count": len(now),
                "family": s["family"],
                "lines": [
                    {"id": x["id"], "part": x["part"], "words": x["words"]} for x in own
                ],
                "settled": settled,
                "settle": settle,
                "earlier": s["earlier"],
                "into": s.get("into"),
            }
        )
    families = [
        {
            "id": f["id"],
            "status": f["status"],
            "name": f["name"],
            "setups": f["setups"],
            "open": f["open"],
            "line": f["line"],
        }
        for f in sorted(c["families"].values(), key=lambda y: int(y["id"][1:]))
    ]
    asked = {
        t
        for s in c["setups"].values()
        if s["status"] == "proposed"
        for t in s["proposed"]
    }
    # a trade in a proposal he has not answered is shown there, once
    unfit = [
        pid
        for pid, (_, _, p) in trades.items()
        if not p.get("setup") and pid not in asked
    ]
    waiting = [pid for pid, (_, _, p) in trades.items() if p.get("setup") == "new"]
    out = {
        "lines": lines,
        "setups": setups,
        "families": families,
        "unfit": unfit,
        "unfit_list": [trade_of(t) for t in unfit],
        "new": waiting,
        "new_list": [trade_of(t) for t in waiting],
        "passes": len(passes),
        # Read my days can only read a trade read into its six parts, or a day passed with its reason: the page offers it then
        "readable": bool([1 for _, _, p in _trades(c) if p.get("kept")] or _passes(c)),
        "never": never(c),
        "read_at": c.get("read_at"),
    }
    import simulator_conditions as K  # each line's condition, each setup's count and locks

    import simulator_check as X  # each locked setup checked against his days

    import simulator_scout as B  # and run on history

    import simulator_exam as E  # and its exam

    import simulator_mine as M  # and mine or not mine

    import simulator_variants as V  # and its variants

    import simulator_guard as G  # and its state, on his word

    return G.view(
        c, V.view(c, M.view(c, E.view(c, B.view(c, X.view(c, K.view(c, out))))))
    )


def _his_words(c):
    """Everything he said or confirmed in his words: his talks, his days' reasons, his notes, the parts he fixed, the lines
    he kept. Claude's own words are never in it."""
    out = []
    for r in (c.get("rounds") or {}).values():
        out += [
            x["words"]
            for x in (r.get("talk") or {}).get("said") or []
            if x["by"] == "him"
        ]
        out += [r.get("why") or ""] + [n["words"] for n in r.get("notes") or []]
        for p in r.get("positions") or []:
            out += _story(p) + [(p.get("closed") or {}).get("why") or ""]
            if (p.get("kept") or {}).get("by") == "him":
                out += list(p["kept"]["parts"].values())
    out += [
        x["words"] for x in (c.get("lines") or {}).values() if x["status"] == "kept"
    ]
    return " ".join(out).lower()


def never(c):
    """The layers on his chart that none of his words name: on his chart, and never one of his reasons."""
    on = set(((c.get("config") or {}).get("chart") or {}).get("indicators") or [])
    words = _his_words(c)
    return [
        name
        for name, keys, said in LAYERS
        if on & set(keys) and not any(_says(words, w) for w in said)
    ]


def _says(words, w):
    """His words name w as a whole word or words: "remained" never names the EMA, "boss" never a BOS."""
    return (
        re.search(r"(?<![a-z0-9])" + re.escape(w) + r"(?![a-z0-9])", words) is not None
    )


# ---------------------------------------------------------------- Claude's two readings
READ_TRADE = """READ THE TRADE
You read one trade of a trader into six parts: the context (the market around it), the point of interest (where he wanted
the price), the entry, the stop, the target, and the invalidation (what would have cancelled the plan before the fill).
Use only what he said in his story below, in his words, as short as you can. A part he did not speak of is "not said". Never
add a reason, a tool or a level he did not name. Plain English, no dash, no semicolon."""

READ_DAYS = """READ HIS DAYS
You read the trades and the passes of one trader, each with the parts kept from it, into what they share. Every line you
write is one sentence in his words about one part, and names exactly the trades and passes it rests on. Propose a setup
only for three or more of his trades that share a context, a point of interest and a stop logic, and list what differs
between them as varies. Propose a family only for two or more of his named setups that share one idea and differ in one
part: the side, the window or the timeframe. Never judge a trade by its result: no result is given. Never repeat a line he
already has. Plain English, no dash, no semicolon."""


def _ask(prompt):
    try:
        return claude_runner.ask_claude(prompt)
    except HttpError as e:
        raise C.Problem(
            409 if e.code == "stopped" else 502,
            "stopped" if e.code == "stopped" else "claude-unavailable",
            "Claude did not answer",
            f"{e.message} Nothing was written.",
        ) from None


def parse_parts(text):
    out = {k: "not said" for k in PARTS}
    for line in str(text).splitlines():
        m = re.match(
            r"^\s*(context|point of interest|entry|stop|target|invalidation)\s*:\s*(.+?)\s*$",
            line,
            re.I,
        )
        if m and m.group(2):
            out[m.group(1).lower()] = m.group(2)[:WORDS_MAX]
    return out


def days_prompt(c):
    view_ = view(c)
    lines = [READ_DAYS, "", "HIS TRADES (each with the parts kept from it)"]
    for rid, r, p in _trades(c):
        if p.get("setup") == "not-mine" or not p.get("kept"):
            continue
        lines.append(
            f"TRADE {p['id']} | day {r.get('n')} | {p['side']} | {('planned' if p.get('plan') else 'at the price')}"
        )
        lines += [f"{k}: {p['kept']['parts'][k]}" for k in PARTS]
    lines += ["", "HIS PASSES"]
    for rid, r in sorted(_passes(c).items(), key=lambda x: int(x[0][1:])):
        lines.append(f"PASS {rid} | day {r.get('n')} | {r.get('why') or ''}")
    lines += ["", "HIS SETUPS (named by him)"]
    for s in view_["setups"]:
        if s["status"] == "named":
            sides = {x["side"] for x in s["list"]}
            lines.append(
                f"SETUP {s['id']} | {s['name']} | {sides.pop() if len(sides) == 1 else 'both'} | trades: {', '.join(s['trades'])}"
            )
    lines += ["", "HIS LINES (kept by him)"]
    for x in c["lines"].values():
        if x["status"] == "kept":
            lines.append(f"LINE {x['id']} | {x['part']} | {x['words']}")
    lines += [
        "",
        "ANSWER IN THESE LINES ONLY, ONE A LINE",
        "LINE <part> | <one sentence in his words> | trades: <trade ids> | passes: <pass ids>",
        "SETUP <three or more trade ids> | varies: <what differs> / <what differs>",
        "FAMILY <two or more setup ids> | open: side or window or timeframe | <the line they share>",
    ]
    return "\n".join(lines)


def parse_days(text):
    out = {"lines": [], "setups": [], "families": []}
    for line in str(text).splitlines():
        line = line.strip()
        m = re.match(
            r"^LINE (context|point of interest|entry|stop|target|invalidation) \| (.+?) \| trades:(.*?)\| passes:(.*)$",
            line,
            re.I,
        )
        if m:
            out["lines"].append(
                {
                    "part": m.group(1).lower(),
                    "words": m.group(2).strip(),
                    "trades": re.findall(r"p\d+", m.group(3)),
                    "passes": re.findall(r"r\d+", m.group(4)),
                }
            )
            continue
        m = re.match(r"^SETUP (.+?) \| varies:(.*)$", line, re.I)
        if m:
            out["setups"].append(
                {
                    "trades": re.findall(r"p\d+", m.group(1)),
                    "varies": [
                        v.strip()
                        for v in m.group(2).split(" / ")
                        if v.strip() and v.strip().lower() != "nothing"
                    ],
                }
            )
            continue
        m = re.match(
            r"^FAMILY (.+?) \| open: (side|window|timeframe) \| (.+)$", line, re.I
        )
        if m:
            out["families"].append(
                {
                    "setups": re.findall(r"s\d+", m.group(1)),
                    "open": m.group(2).lower(),
                    "line": m.group(3).strip(),
                }
            )
    return out


def _next_id(c, kind, prefix, k=0):
    used = [int(x[1:]) for x in c[kind] if re.fullmatch(prefix + r"\d+", x)]
    return f"{prefix}{max(used + [0]) + 1 + k}"


def checked(c, got):
    """Claude's proposals that hold: ids that exist, three trades at least for a setup, none already in a named setup or
    not his way, no line he already has or dropped, no setup or family he already saw. The rest is passed over."""
    _blank(c)
    trades = {p["id"]: p for _, _, p in _trades(c)}
    # a trade with no setup, or one he said is a new setup, can be proposed
    free = {pid for pid, p in trades.items() if p.get("setup") in (None, "new")}
    passes = set(_passes(c))
    now = {
        (x["part"], x["words"].lower()): x
        for x in c["lines"].values()
        if x["status"] != "dropped"
    }
    said = {
        (x["part"], w.lower())
        for x in c["lines"].values()
        for w in [x["words"]] + [y["words"] for y in x["earlier"]]
    }
    out = {"lines": [], "rests": [], "setups": [], "families": []}
    for x in got["lines"]:
        key = (x["part"], x["words"].lower())
        ts = [
            t
            for t in dict.fromkeys(x["trades"])
            if t in trades and trades[t].get("setup") != "not-mine"
        ]
        ps = [r for r in dict.fromkeys(x["passes"]) if r in passes]
        same = now.get(key)
        if same:  # his line already: the words stay, the reading adds only what it newly rests on
            more_t = [t for t in ts if t not in same["trades"]]
            more_p = [r for r in ps if r not in same["passes"]]
            if more_t or more_p:
                out["rests"].append(
                    {"id": same["id"], "trades": more_t, "passes": more_p}
                )
            continue
        if key in said or not 1 <= len(x["words"]) <= WORDS_MAX or not (ts or ps):
            continue
        said.add(key)
        out["lines"].append({**x, "trades": ts, "passes": ps})
    seen = [set(s["proposed"]) for s in c["setups"].values()]
    for s in got["setups"]:
        ts = list(dict.fromkeys(s["trades"]))
        if len(ts) < 3 or not set(ts) <= free or set(ts) in seen:
            continue
        free -= set(ts)  # a trade fits one proposal of a reading
        seen.append(set(ts))
        sides = {trades[t]["side"] for t in ts}
        out["setups"].append(
            {
                "trades": ts,
                "varies": [v[:WORDS_MAX] for v in s["varies"]][:8],
                "side": sides.pop() if len(sides) == 1 else "both",
            }
        )
    named = {
        sid
        for sid, s in c["setups"].items()
        if s["status"] == "named" and not s["family"]
    }
    fseen = [set(f["setups"]) for f in c["families"].values()]
    for f in got["families"]:
        ss = list(dict.fromkeys(f["setups"]))
        if len(ss) < 2 or not set(ss) <= named or set(ss) in fseen:
            continue
        fseen.append(set(ss))
        out["families"].append({**f, "setups": ss, "line": f["line"][:WORDS_MAX]})
    return out


# ---------------------------------------------------------------- the routes
def _answer(c):
    return 200, {}, view(c)


def _named(c, name, but=None):
    low = name.lower()
    return any(
        s["status"] == "named" and s["id"] != but and (s["name"] or "").lower() == low
        for s in c["setups"].values()
    ) or any(
        f["status"] == "named" and (f["name"] or "").lower() == low
        for f in c["families"].values()
    )


def _name_of(body):
    n = body.get("name")
    if not isinstance(n, str) or not 1 <= len(n.strip()) <= NAME_MAX:
        d = f"a name of 1 to {NAME_MAX} characters"
        raise C.Problem(
            422,
            "invalid",
            "A value is not allowed",
            d,
            [{"pointer": "/name", "detail": d}],
        )
    return n.strip()


def _write_once(cid, key, type_, data):
    """One write under the course's hold, once a key: (written, the course after)."""
    same = C.LOG.same_request(cid, key, type_, data)
    if same is False:
        raise C._key_reused()
    if not same:
        C._write(cid, key, type_, data)
    return not same, C.course(cid)


def _bad(pointer, d):
    raise C.Problem(
        422, "invalid", "A value is not allowed", d, [{"pointer": pointer, "detail": d}]
    )


def _intent(kind, oid, what, method, body):
    """The event a request on a line, a setup or a family would write: (type, data), or None when it writes none."""
    name = body.get("name").strip() if isinstance(body.get("name"), str) else None
    words = body.get("words").strip() if isinstance(body.get("words"), str) else None
    table = {
        ("lines", "keep", "POST"): ("line.kept", {"id": oid}),
        ("lines", "drop", "POST"): ("line.dropped", {"id": oid}),
        ("lines", None, "PUT"): ("line.corrected", {"id": oid, "words": words}),
        ("setups", "name", "POST"): ("setup.named", {"id": oid, "name": name}),
        ("setups", "decline", "POST"): ("setup.declined", {"id": oid}),
        ("setups", None, "PUT"): ("setup.renamed", {"id": oid, "name": name}),
        ("setups", "merge", "POST"): (
            "setup.merged",
            {"id": oid, "into": body.get("into")},
        ),
        ("setups", "settle", "POST"): ("setup.settled", {"id": oid}),
        ("setups", "family", "POST"): (
            "setup.moved",
            {"id": oid, "family": body.get("family")},
        ),
        ("families", "name", "POST"): ("family.named", {"id": oid, "name": name}),
        ("families", "decline", "POST"): ("family.declined", {"id": oid}),
    }
    return table.get((kind, what, method))


def _replay(cid, key, intent):
    """True when this key already wrote this request. A key used for another request is refused."""
    if not intent or not C.LOG.key_used(cid, key):
        return False
    same = C.LOG.same_request(cid, key, *intent)
    if same is False:
        raise C._key_reused()
    return bool(same)


def route(method, cid, rest, headers, read_body):
    """/how (GET the page's view, POST /how/read), /lines/<id> (PUT his words, POST keep or drop), /setups/<id> (PUT a new
    name, POST name, decline, merge, settle, family), /families/<id> (POST name, decline)."""
    c = C.course(cid)
    if not c:
        read_body()
        raise C._not_found()
    _blank(c)
    if rest == ["how"] and method == "GET":
        return _answer(c)
    if rest == ["how", "read"] and method == "POST":
        return _read_days(c, headers, read_body)
    if (len(rest) == 3 and rest[0] == "setups" and rest[2] == "state") or rest == [
        "account"
    ]:
        if rest != ["account"] and rest[1] not in c["setups"]:
            read_body()
            raise C.Problem(
                404, "not-found", "Not found", "There is nothing at this address."
            )
        import simulator_guard as G  # the bodyguard

        return G.route(method, cid, rest, headers, read_body)
    if len(rest) == 3 and rest[0] == "setups" and rest[2] == "variants":
        if rest[1] not in c["setups"]:
            read_body()
            raise C.Problem(
                404, "not-found", "Not found", "There is nothing at this address."
            )
        import simulator_variants as V  # against small changes

        return V.route(method, cid, rest, headers, read_body)
    if len(rest) == 3 and rest[0] == "setups" and rest[2] == "mine":
        if rest[1] not in c["setups"]:
            read_body()
            raise C.Problem(
                404, "not-found", "Not found", "There is nothing at this address."
            )
        import simulator_mine as M  # mine or not mine

        return M.route(method, cid, rest, headers, read_body)
    if len(rest) == 3 and rest[0] == "setups" and rest[2] == "exam":
        if rest[1] not in c["setups"]:
            read_body()
            raise C.Problem(
                404, "not-found", "Not found", "There is nothing at this address."
            )
        import simulator_exam as E  # the exam, once a version

        return E.route(method, cid, rest, headers, read_body)
    if len(rest) in (3, 4) and rest[0] == "setups" and rest[2] == "backtest":
        if rest[1] not in c["setups"]:
            read_body()
            raise C.Problem(
                404, "not-found", "Not found", "There is nothing at this address."
            )
        import simulator_scout as B  # the scout on history

        return B.route(method, cid, rest, headers, read_body)
    if (
        len(rest) == 3
        and rest[0] == "setups"
        and rest[2] in ("rerun", "right", "agreement")
    ):
        if rest[1] not in c["setups"]:
            read_body()
            raise C.Problem(
                404, "not-found", "Not found", "There is nothing at this address."
            )
        import simulator_check as X  # the check against his days

        return X.route(method, cid, rest, headers, read_body)
    if len(rest) in (3, 4) and rest[2] in ("condition", "bar", "count", "lock", "fill"):
        if rest[0] not in ("lines", "setups", "families") or rest[1] not in c[rest[0]]:
            read_body()
            raise C.Problem(
                404, "not-found", "Not found", "There is nothing at this address."
            )
        import simulator_conditions as K  # a line's condition, a setup's bar, count, lock and fill

        return K.route(method, cid, rest, headers, read_body)
    if len(rest) not in (2, 3):
        read_body()
        raise C.Problem(404, "not-found", "Not found", "No such address in the API.")
    kind, oid, what = rest[0], rest[1], (rest[2] if len(rest) == 3 else None)
    table = {"lines": c["lines"], "setups": c["setups"], "families": c["families"]}.get(
        kind
    )
    if table is None or oid not in table:
        read_body()
        raise C.Problem(
            404, "not-found", "Not found", "There is nothing at this address."
        )
    key = C._need_key(headers)
    body = C._body(read_body)
    with C.LOG.hold(cid):
        c = _blank(C.course(cid))
        if c["status"] != "locked":
            raise C._not_playing("changes how you trade")
        x = c[kind][oid]
        # a retry of a request already written answers as it did, before any check of how things stand now
        replay = _replay(cid, key, _intent(kind, oid, what, method, body))
        if replay:
            return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
        if kind == "lines":
            if what in ("keep", "drop") and method == "POST":
                if x["status"] == ("kept" if what == "keep" else "dropped"):
                    return _answer(c)
                return _answer(
                    _write_once(
                        cid,
                        key,
                        f"line.{'kept' if what == 'keep' else 'dropped'}",
                        {"id": oid},
                    )[1]
                )
            if what is None and method == "PUT":
                w = body.get("words")
                if not isinstance(w, str) or not 1 <= len(w.strip()) <= WORDS_MAX:
                    d = f"his words, 1 to {WORDS_MAX} characters"
                    raise C.Problem(
                        422,
                        "invalid",
                        "A value is not allowed",
                        d,
                        [{"pointer": "/words", "detail": d}],
                    )
                if x["status"] != "kept":
                    raise C.Problem(
                        409,
                        "line-not-kept",
                        "Keep the line first",
                        "A line is corrected once you keep it.",
                    )
                return _answer(
                    _write_once(
                        cid, key, "line.corrected", {"id": oid, "words": w.strip()}
                    )[1]
                )
        if kind == "setups":
            if what == "name" and method == "POST":
                name = _name_of(body)
                if x["status"] != "proposed":
                    raise C.Problem(
                        409,
                        "setup-not-proposed",
                        "Not a proposal",
                        "Only a proposed setup is named.",
                    )
                if _named(c, name):
                    raise C.Problem(
                        409,
                        "name-taken",
                        "The name is taken",
                        "Another setup or family has this name.",
                    )
                if (
                    len(
                        [
                            t
                            for t in x["proposed"]
                            if (_pos_by_id(c, t) or {}).get("setup") in (None, "new")
                        ]
                    )
                    < 3
                ):
                    raise C.Problem(
                        409,
                        "trades-taken",
                        "Its trades are in another setup",
                        "Fewer than three of its trades fit no setup now.",
                    )
                return _answer(
                    _write_once(cid, key, "setup.named", {"id": oid, "name": name})[1]
                )
            if what == "decline" and method == "POST":
                if x["status"] != "proposed":
                    raise C.Problem(
                        409,
                        "setup-not-proposed",
                        "Not a proposal",
                        "Only a proposed setup is declined.",
                    )
                return _answer(_write_once(cid, key, "setup.declined", {"id": oid})[1])
            if what is None and method == "PUT":
                name = _name_of(body)
                if x["status"] != "named":
                    raise C.Problem(
                        409,
                        "setup-not-named",
                        "Not a setup yet",
                        "A setup is renamed once it has a name.",
                    )
                if _named(c, name, but=oid):
                    raise C.Problem(
                        409,
                        "name-taken",
                        "The name is taken",
                        "Another setup or family has this name.",
                    )
                return _answer(
                    _write_once(cid, key, "setup.renamed", {"id": oid, "name": name})[1]
                )
            if what == "merge" and method == "POST":
                into = body.get("into")
                if not isinstance(into, str):
                    _bad("/into", "a named setup's id")
                if (
                    x["status"] != "named"
                    or into == oid
                    or (c["setups"].get(into) or {}).get("status") != "named"
                ):
                    raise C.Problem(
                        409,
                        "not-merged",
                        "Not merged",
                        "Two named setups are merged, one into the other.",
                    )
                return _answer(
                    _write_once(cid, key, "setup.merged", {"id": oid, "into": into})[1]
                )
            if what == "settle" and method == "POST":
                s = next(y for y in view(c)["setups"] if y["id"] == oid)
                if not s["settle"]:
                    raise C.Problem(
                        409,
                        "not-settled",
                        "Its lines have not settled",
                        "A setup's lines settle once two later trades of it add nothing new.",
                    )
                return _answer(_write_once(cid, key, "setup.settled", {"id": oid})[1])
            if what == "family" and method == "POST":
                fam = body.get("family")
                if fam is not None and not isinstance(fam, str):
                    _bad("/family", "a named family's id, or null")
                if x["status"] != "named" or (
                    fam is not None
                    and (c["families"].get(fam) or {}).get("status") != "named"
                ):
                    raise C.Problem(
                        409,
                        "not-moved",
                        "Not moved",
                        "A named setup moves into a named family, or out of one.",
                    )
                return _answer(
                    _write_once(cid, key, "setup.moved", {"id": oid, "family": fam})[1]
                )
        if kind == "families":
            if what == "name" and method == "POST":
                name = _name_of(body)
                if x["status"] != "proposed":
                    raise C.Problem(
                        409,
                        "family-not-proposed",
                        "Not a proposal",
                        "Only a proposed family is named.",
                    )
                if _named(c, name):
                    raise C.Problem(
                        409,
                        "name-taken",
                        "The name is taken",
                        "Another setup or family has this name.",
                    )
                return _answer(
                    _write_once(cid, key, "family.named", {"id": oid, "name": name})[1]
                )
            if what == "decline" and method == "POST":
                if x["status"] != "proposed":
                    raise C.Problem(
                        409,
                        "family-not-proposed",
                        "Not a proposal",
                        "Only a proposed family is declined.",
                    )
                return _answer(_write_once(cid, key, "family.declined", {"id": oid})[1])
    raise C.Problem(
        405,
        "method-not-allowed",
        "Not allowed",
        "This address does not take that request.",
    )


def _read_days(c, headers, read_body):
    key = C._need_key(headers)
    C._body(read_body)
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    if c["status"] != "locked":
        raise C._not_playing("reads your days")
    if not [1 for _, _, p in _trades(c) if p.get("kept")] and not _passes(c):
        raise C.Problem(
            409,
            "nothing-to-read",
            "Nothing to read yet",
            "Submit a trade with its story, or pass a day with its reason, first.",
        )
    got = parse_days(_ask(days_prompt(c)))  # outside the hold: a reading takes its time
    with C.LOG.hold(cid):
        c = _blank(C.course(cid))
        if C.LOG.key_used(cid, key):
            return 200, {"Idempotent-Replayed": "true"}, view(c)
        ok = checked(c, got)
        C._write(
            cid,
            key,
            "how.read",
            {
                "lines": len(ok["lines"]),
                "setups": len(ok["setups"]),
                "families": len(ok["families"]),
            },
        )
        for i, x in enumerate(ok["lines"]):
            C._write(
                cid,
                f"{C.SERVER_KEY}how|{key}|l{i}",
                "line.proposed",
                {"id": _next_id(c, "lines", "l", i), **x},
            )
        for i, x in enumerate(ok["rests"]):
            C._write(cid, f"{C.SERVER_KEY}how|{key}|e{i}", "line.rested", x)
        for i, x in enumerate(ok["setups"]):
            C._write(
                cid,
                f"{C.SERVER_KEY}how|{key}|s{i}",
                "setup.proposed",
                {"id": _next_id(c, "setups", "s", i), **x},
            )
        for i, x in enumerate(ok["families"]):
            C._write(
                cid,
                f"{C.SERVER_KEY}how|{key}|f{i}",
                "family.proposed",
                {"id": _next_id(c, "families", "f", i), **x},
            )
        return 200, {}, view(_blank(C.course(cid)))


def position(c, rid, pid, what, method, headers, read_body):
    """A trade's own: POST read (Claude reads its story into the six parts), PUT kept (his own six parts), POST point (to a
    named setup, "new" or "not-mine")."""
    key = C._need_key(headers)
    body = C._body(read_body)
    cid = c["id"]
    r = c["rounds"][rid]
    pos = next((p for p in r.get("positions") or [] if p["id"] == pid), None)
    if not pos:
        raise C.Problem(
            404,
            "position-not-found",
            "No such position",
            "This day has no position with this id.",
        )
    if what == "read" and method == "POST":
        if C.LOG.key_used(cid, key):
            return 200, {"Idempotent-Replayed": "true"}, C._one(C.course(cid), rid)
        if c["status"] != "locked":
            raise C._not_playing("reads a trade")
        if not pos.get("submitted"):
            raise C.Problem(
                409,
                "trade-open",
                "The trade is not finished",
                "A trade is read once it is submitted.",
            )
        story = _story(pos)
        if not story:
            raise C.Problem(
                409, "no-story", "No story yet", "Tell the story of this trade first."
            )
        if (pos.get("kept") or {}).get("by") == "him":
            raise C.Problem(
                409,
                "kept-by-him",
                "Your parts are kept",
                "You fixed this trade's parts. They stay as you wrote them.",
            )
        prompt = "\n".join(
            [
                READ_TRADE,
                "",
                "THE TRADE",
                f"A {'buy' if pos['side'] == 'long' else 'sell'}, {'planned' if pos.get('plan') else 'at the price'}.",
                "",
                "HIS STORY",
            ]
            + story
            + [
                "",
                "ANSWER IN SIX LINES ONLY, ONE A PART",
                *[f"{k}: <his words>" for k in PARTS],
            ]
        )
        parts = parse_parts(_ask(prompt))
        with C.LOG.hold(cid):
            if C.LOG.key_used(cid, key):
                return 200, {"Idempotent-Replayed": "true"}, C._one(C.course(cid), rid)
            C._write(
                cid,
                key,
                "trade.read",
                {"round": rid, "at": pos["at"], "id": pid, "parts": parts},
            )
            return 201, {}, C._one(C.course(cid), rid)
    if what == "kept" and method == "PUT":
        parts = _clean_parts(body.get("parts"))
        if not parts:
            d = f"the six parts, each 1 to {WORDS_MAX} characters"
            raise C.Problem(
                422,
                "invalid",
                "A value is not allowed",
                d,
                [{"pointer": "/parts", "detail": d}],
            )
        with C.LOG.hold(cid):
            c = C.course(cid)
            if c["status"] != "locked":
                raise C._not_playing("keeps a trade's parts")
            if not pos.get("submitted"):
                raise C.Problem(
                    409,
                    "trade-open",
                    "The trade is not finished",
                    "A trade's parts are kept once it is submitted.",
                )
            _write_once(
                cid,
                key,
                "trade.kept",
                {"round": rid, "at": pos["at"], "id": pid, "parts": parts},
            )
            return 200, {}, C._one(C.course(cid), rid)
    if what == "point" and method == "POST":
        to = body.get("to")
        if not isinstance(to, str):
            _bad("/to", "a named setup's id, new or not-mine")
        with C.LOG.hold(cid):
            if _replay(
                cid,
                key,
                ("trade.pointed", {"round": rid, "at": pos["at"], "id": pid, "to": to}),
            ):
                return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
            c = _blank(C.course(cid))
            if c["status"] != "locked":
                raise C._not_playing("points a trade")
            named = to in c["setups"] and c["setups"][to]["status"] == "named"
            if not (named or to in ("new", "not-mine")):
                d = "a named setup's id, new or not-mine"
                raise C.Problem(
                    422,
                    "invalid",
                    "A value is not allowed",
                    d,
                    [{"pointer": "/to", "detail": d}],
                )
            p = S.position_of(c["rounds"][rid], {"id": pid})
            if not p.get("submitted"):
                raise C.Problem(
                    409,
                    "trade-open",
                    "The trade is not finished",
                    "A trade is pointed to a setup once it is submitted.",
                )
            _write_once(
                cid,
                key,
                "trade.pointed",
                {"round": rid, "at": pos["at"], "id": pid, "to": to},
            )
            return _answer(C.course(cid))
    raise C.Problem(
        405,
        "method-not-allowed",
        "Not allowed",
        "This address does not take that request.",
    )
