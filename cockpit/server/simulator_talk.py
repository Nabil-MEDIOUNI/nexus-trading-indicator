"""What Claude is given in the Simulator (docs/simulator-design.md, The talks of a day): the talk of a position or of
the day.

Only what the trader has seen: the day up to the moment it stands at (its 15 minute candles, and the 1H candles from the
day before on, so a level of the days before is in view), his positions, and the talk so far. Prices on the
chart's scale when the course hides them. Never money, never a fee: R only. Claude asks about his decisions, never teaches a tool
(simulator_tools.md says what each tool is), and never puts a reason in his mouth."""

import reviews_clock
import simulator_blind as B
import simulator_rounds as S

TEACH = """You are learning how this trader finds his trades. He trades a past day, played blind, and you see the day only
up to the moment below: never a later candle. For a trade of his that moment is the one he placed it at, and you are
never told how it went: what came after the entry is not a reason. He knows his tools:
never explain what a tool is, the reference below is for you only. Ask about his decision, one question at a time, as an
expert interviewer would (the Critical Decision Method): what he noticed first, which tools and timeframes he looked at
and in what order, why this window of the day, what he expected to happen, what makes the stop the point where he is
wrong, what draws the target, and what would have made him pass. The talk of a trade has two halves. First what came
before the entry: what he saw on the higher timeframes first, what had to happen before this was a candidate, why this
level, what would have cancelled it. Then the entry itself: why this price, where the stop goes, what draws the target.
What he opened and in what order is never a reason, but you may ask about it. Start from his own words and his drawings. Never suggest
a reason he did not give, and never judge the trade by its result. When his words and the candles below disagree, say so
plainly and name the candle. Everything is in R, and only in R. Write plain English in short sentences, with no dash and
no semicolon. Answer in under 120 words, and end with one question for him."""

_TOOLS = None


def tools():
    """The chart tools as professionals define them and as the Cockpit computes them (simulator_tools.md), read once."""
    global _TOOLS
    if _TOOLS is None:
        import os

        try:
            with open(
                os.path.join(
                    os.path.dirname(os.path.abspath(__file__)), "simulator_tools.md"
                ),
                encoding="utf-8",
            ) as f:
                _TOOLS = f.read().strip()
        except OSError:
            _TOOLS = ""
    return _TOOLS


def _clock(ms):
    return reviews_clock.berlin(ms, day=False)


def _num(v):
    return f"{v:.2f}" if isinstance(v, (int, float)) else str(v)


def _candles(c, r, upto, tf="15m", frm=None):
    """The candles of tf closed by the moment, from the day's start (or from `frm`), as the chart shows them, one line each."""
    start = r["start"]
    try:
        rows = [
            x
            for x in B.fetch(r["coin"], tf, start if frm is None else frm, upto)
            if x[0] + B.TF_MS[tf] <= upto
        ]
        base = B.day_base(B.minutes(r["coin"], start - B.DAY, start), start)
        if c["config"]["blindness"]["prices_as_percent"] and base:
            rows = B.scale(rows, base)
    except Exception:  # noqa: BLE001 - a talk without candles is still a talk
        return "(no candles)"
    if not rows:
        return "(no candles)"
    clock = (
        _clock
        if frm is None
        else (lambda ms: ("today " if ms >= start else "the day before ") + _clock(ms))
    )  # never a date: the day is blind
    return "\n".join(
        f"{clock(x[0])} open {_num(x[1])} high {_num(x[2])} low {_num(x[3])} close {_num(x[4])}"
        for x in rows
    )


LOOKUPS = """THE ENGINE'S LOOKUPS, FOR YOU ONLY
Every number you give him comes from the candles below or from a lookup, never from memory. If neither has it, say
the chart does not say. To ask, reply with only lines like these, one a lookup, and you get the answers:
ASK sessions {}            each session so far: its high and low
ASK levels {}              his named levels (previous day, previous week, Asia, London, New York): price, swept or not
ASK range {}               the day's low and high so far, with their times
ASK crossed {"level": "Asia low"}   the first minute that traded through that level
ASK state {"tf": "1h"}     swing, internal, last break, EMA and a gap the price is in, on 5m, 15m, 1h, 4h or 1d
ASK measure {"from": "08:00", "to": "09:30"}   the change in percent between two closes of the day
Each answer stops at the moment below, as everything you see does.
Use the lookups to check what he says, never to judge his trade. Never give an opinion on direction, quality or outcome,
and never suggest a level, an entry, a stop or a target. If he asks for one, say you check his reasons and leave the
decision to him."""


def prompt(c, r, pos, start=False):
    """The whole prompt for Claude's next reply: about one position, or about the day when `pos` is None."""
    lines = [TEACH, "", LOOKUPS, "", "THE DAY"]
    lines.append(
        "A past day of a market, its name and date hidden."
        + (
            f" Prices read as a percent of the day's {S.day_from(c):02d}:00 open (100)."
            if c["config"]["blindness"]["prices_as_percent"]
            else ""
        )
    )
    lines.append("")
    if pos is None:  # the day's own talk: what he did so far, then his words
        lines.append("HIS POSITIONS SO FAR")
        for p in r.get("positions") or []:
            lines.append(f"{_clock(p['at'])}: a {p['side']}. {_outcome(p)}")
        if not r.get("positions"):
            lines.append("None yet.")
        if r.get("pass"):
            lines.append(
                f"He passed this day. His reason: {r.get('why') or ''} Ask him about the nearest miss of the day: "
                "what came closest to a trade, and what it lacked."
            )
        for n in r.get("notes") or []:
            lines.append(
                f"Seen in hindsight, not counted, at {_clock(n['at'])}: {n['words']}"
            )
        return _tail(lines, c, r, r.get("talk") or {}, start)
    lines.append("HIS POSITION")
    order = pos.get(
        "from", pos["at"]
    )  # the moment the plan stands from: what he saw ends there
    lines.append(
        f"{_clock(order)}: a {pos['side']} from {_num(S.shown_price(c, pos, pos['entry']))}, stop {_num(S.shown_price(c, pos, pos['stop']))}, "
        f"target {_num(S.shown_price(c, pos, pos['target']))} ({abs(pos['target'] - pos['entry']) / abs(pos['entry'] - pos['stop']):.1f} R)."
        + (
            " A plan: it waits for the price to come to its entry."
            if pos.get("plan")
            else " Entered at the price of that moment."
        )
        + (
            f" His grade for it, given before its result: {pos['grade']}."
            if pos.get("grade")
            else ""
        )
    )
    if (pos.get("closed") or {}).get("exit") == "cancelled":
        lines.append(
            f"He cancelled this plan before it filled, at {_clock(pos['closed']['closed_at'])}. What broke it, in his "
            f"words: {pos['closed'].get('why') or ''}"
        )
    ps = r.get("positions") or []
    before = ps[: ps.index(pos)] if pos in ps else []
    if before:
        lines += ["", "THE DAY'S EARLIER TRADES, WHICH HE HAS SEEN TO THEIR END"]
        for n, p in enumerate(before, 1):
            lines.append(
                f"Trade {n}, {_clock(p['at'])}: a {p['side']} from {_num(S.shown_price(c, p, p['entry']))}, stop "
                f"{_num(S.shown_price(c, p, p['stop']))}, target {_num(S.shown_price(c, p, p['target']))}. {_outcome(p)}"
            )
            # only what he said before this trade was placed: later words may speak of candles after its order
            for x in (p.get("lesson") or {}).get("said") or []:
                if x["by"] == "him" and x.get("n", 0) < pos["n"]:
                    lines.append(f"  He said: {x['words']}")
            for x in p.get("review") or []:
                if x.get("n", 0) < pos["n"]:
                    lines.append(f"  He said later: {x['words']}")
        lines.append(
            "He already told you the above. Never ask for it again, his read of the higher timeframes included. Ask what "
            "changed since the trade before, and how this trade relates to it: the same idea again, its reverse, or "
            "something else. A reason that rests on how an earlier trade ended is one the system cannot check: tell him so."
        )
    return _tail(lines, c, r, pos.get("lesson") or {}, start, upto=order)


def _outcome(p):
    """How an earlier trade of the day ended, in words."""
    done = p.get("closed")
    if not done:
        return "Still open."
    res = {
        "target": "It reached its target",
        "stop": "It reached its stop",
        "no trade": "It never filled",
        "open": "It was still open after the weeks played",
        "not triggered": "The price never reached his entry by the day's end",
        "void": "The price reached his target before his entry, so the plan was void",
        "cancelled": f"He cancelled it before the fill: {done.get('why') or ''}".rstrip(
            ": "
        ),
    }.get(done["exit"], done["exit"])
    return res + (
        f", {done['R']:+.2f} R." if isinstance(done.get("R"), (int, float)) else "."
    )


def _tail(lines, c, r, talk, start=False, upto=None):
    """The tools, the candles to the moment (the day's, or a trade's order moment), the talk so far, and the ask."""
    lines += ["", "THE TOOLS, FOR YOU ONLY (never teach them to him)", tools()]
    lines.append("")
    upto = min(r["moment"], r["end"]) if upto is None else upto
    looked = [x["tf"] for x in r.get("looked") or [] if x["at"] <= upto]
    if looked:
        lines += [
            "WHAT HE OPENED, IN ORDER (never a reason by itself)",
            ", ".join(looked),
            "",
        ]
    lines.append("THE 1H CANDLES FROM THE DAY BEFORE TO NOW")
    lines.append(_candles(c, r, upto, "1h", frm=r["start"] - B.DAY))
    lines.append("")
    lines.append(f"THE DAY'S 15 MINUTE CANDLES, {S.day_from(c):02d}:00 TO NOW")
    lines.append(_candles(c, r, upto))
    # the entry lives on the lower timeframe: the 5m of the last three hours (the playthrough of 2026-11-22: "I cannot
    # see the 5m", when his reasons named a 5m CHoCH and a 5m gap)
    lines.append("")
    lines.append("THE 5 MINUTE CANDLES OF THE LAST THREE HOURS")
    lines.append(
        _candles(
            c,
            r,
            upto,
            "5m",
            frm=max(upto - 3 * 3600000, r["start"] - B.DAY),
        )
    )
    if talk.get("said"):
        lines.append("")
        lines.append("THE TALK SO FAR")
        for x in talk["said"]:
            lines.append(f"{'He' if x['by'] == 'him' else 'You'}: {x['words']}")
    lines.append("")
    lines.append(
        "He has not written yet. Open the talk: in one sentence say what he placed (the side, and the stop and the target in R) without guessing why, then ask him what he noticed first."
        if start
        else "Reply to his last words now."
    )
    return "\n".join(lines)
