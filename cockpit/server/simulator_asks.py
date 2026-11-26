"""The engine's lookups Claude may ask for in a day's talk (PLAN.md Chapter 5, "What you can ask for"): every number of an
answer comes from one of these, never from memory. Each reads the day only up to its cursor (a blind window shows
nothing after it), gives prices on the page's own scale (the scale of the talk's prompt) and times as the day's Berlin
clock, and never a market's name or a date.

    run(c, rid, name, args) -> {"ok": True, ...the answer} or {"ok": False, "why": ...}

  sessions  {}                        each session box so far: its name, high and low, and whether it still runs
  levels    {}                        his named levels: how far from the price now, and swept or not
  range     {}                        the day's low and high so far, each with its time
  crossed   {"level": name}           the first minute that traded through one of his named levels, or none
  state     {"tf": "5m"|...|"1d"}     the engine on one timeframe: swing, internal, its last break, EMA, a gap the price is in
  measure   {"from": "HH:MM", "to": "HH:MM"}   the price change between two closes, in percent, and the minutes between

In a talk Claude asks with a line of its own: ASK <name> <json args>. The server answers and asks Claude again
(simulator_courses._talk, at most ASK_ROUNDS rounds)."""

import json
import re


ASK_ROUNDS = 3
NAMES = ("sessions", "levels", "range", "crossed", "state", "measure")
_ASK = re.compile(r"^\s*ASK\s+([a-z]+)\s*(\{.*\})?\s*$", re.M)


def asks_in(reply):
    """The lookups a reply asks for, [(name, args)], in its order. A reply with none is an answer."""
    out = []
    for m in _ASK.finditer(reply or ""):
        try:
            args = json.loads(m.group(2) or "{}")
        except ValueError:
            args = None
        out.append((m.group(1), args if isinstance(args, dict) else {}))
    return out


def _clock(t):
    import reviews_clock as RC

    return RC.berlin(t, day=False)


def _minute_of_clock(r, hhmm):
    """A Berlin clock time of the day (HH:MM) as its moment, or None."""
    import reviews_clock as RC

    m = re.fullmatch(r"(\d{1,2}):(\d{2})", str(hhmm or "").strip())
    if not m:
        return None
    for t in range(
        r["start"], r["end"] + 1, 60000
    ):  # the day's minutes: its clock may start at 00:00 or 07:00
        if RC.berlin(t, day=False) == f"{int(m.group(1)):02d}:{m.group(2)}":
            return t
    return None


def run(c, rid, name, args, upto=None):
    """One lookup on a day of a simulation, up to its cursor."""
    import simulator_blind as B
    import simulator_claims as K
    import simulator_courses as C

    r = c["rounds"].get(rid)
    if not r:
        return {"ok": False, "why": "no such day"}
    if name not in NAMES:
        return {"ok": False, "why": f"no lookup named {name}: {', '.join(NAMES)}"}
    # the cursor: nothing after it, ever. A trade's talk passes its order moment, never the day's later one (the review
    # of Chapter 5, H1: Claude learned how a trade ended from a lookup)
    at = min(r["moment"], r["end"]) if upto is None else min(upto, r["moment"])
    _, now, _, k = C._prices_now(c, r, at)
    rows = [x for x in B.minutes(r["coin"], at - K.LEVELS_SPAN, at) if x[0] + B.M <= at]
    day = [x for x in rows if x[0] >= r["start"]]

    def px(p):
        return round(p / k, 6)

    if name == "sessions":
        import reviews_clock as RC

        boxes = RC.sessions(rows, at, keep=6, raw=True)
        return {
            "ok": True,
            "sessions": [
                {
                    "name": b["name"],
                    "from": b["from"],
                    "to": b["to"],
                    "high": px(b["high"]),
                    "low": px(b["low"]),
                    "running": b["running"],
                }
                for b in boxes
                if b["_start"] >= r["start"] - 6 * 60 * B.M
            ],
        }
    if name == "levels":
        lv = K.levels_at(rows, at)
        return {
            "ok": True,
            "price": px(now),
            "levels": {
                n: {"price": px(v["price"]), "swept": v["swept"]} for n, v in lv.items()
            },
        }
    if name == "range":
        if not day:
            return {"ok": False, "why": "no minute of the day yet"}
        lo = min(day, key=lambda x: (x[3], x[0]))
        hi = max(day, key=lambda x: (x[2], -x[0]))
        return {
            "ok": True,
            "low": px(lo[3]),
            "low_at": _clock(lo[0]),
            "high": px(hi[2]),
            "high_at": _clock(hi[0]),
        }
    if name == "crossed":
        lv = K.levels_at(rows, at).get(str(args.get("level") or ""))
        if not lv:
            return {
                "ok": False,
                "why": "no such level: " + ", ".join(sorted(K.levels_at(rows, at))),
            }
        high = "high" in str(args.get("level"))
        hit = K.first_cross(
            rows, lv, high
        )  # never a minute before the level was made (the review of Chapter 5, M3)
        return {
            "ok": True,
            "level": px(lv["price"]),
            "crossed_at": _clock(hit) if hit else None,
        }
    if name == "state":
        tf = str(args.get("tf") or "")
        st = (C.ENTRY_STATE(r["coin"], at, now) or {}).get(tf)
        if not st:
            return {
                "ok": False,
                "why": "the engine has no state for that timeframe here",
            }
        lb = st["internal"].get("lastBreak")
        inside = (st.get("fvg") or {}).get("inside")
        return {
            "ok": True,
            "swing": st["swing"]["bias"],
            "internal": st["internal"]["state"],
            "last_break": f"{lb['kind']} {lb['dir']}" if lb else None,
            "ema": st["ema"]["state"],
            "gap_inside": {
                "dir": inside["dir"],
                "low": px(inside["lo"]),
                "high": px(inside["hi"]),
            }
            if inside
            else None,
        }
    # measure
    a, b = _minute_of_clock(r, args.get("from")), _minute_of_clock(r, args.get("to"))
    if a is None or b is None or not a < b:
        return {
            "ok": False,
            "why": "from and to: two clock times of the day, HH:MM, from before to",
        }
    if b > at:
        return {"ok": False, "why": "after the cursor: the day has not reached it"}
    ca = next((x[4] for x in reversed(day) if x[0] + B.M <= a), None)
    cb = next((x[4] for x in reversed(day) if x[0] + B.M <= b), None)
    if ca is None or cb is None:
        return {"ok": False, "why": "no close at one of those times"}
    return {
        "ok": True,
        "change_pct": round(100 * (cb - ca) / ca, 4),
        "minutes": (b - a) // B.M,
    }
