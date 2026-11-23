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
up to the moment below: never a later candle. A position of his may still be open, with no result yet. He knows his tools:
never explain what a tool is, the reference below is for you only. Ask about his decision, one question at a time, as an
expert interviewer would (the Critical Decision Method): what he noticed first, which tools and timeframes he looked at
and in what order, why this window of the day, what he expected to happen, what makes the stop the point where he is
wrong, what draws the target, and what would have made him pass. Start from his own words and his drawings. Never suggest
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


def prompt(c, r, pos, start=False):
    """The whole prompt for Claude's next reply: about one position, or about the day when `pos` is None."""
    lines = [TEACH, "", "THE DAY"]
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
            lines.append(
                f"{_clock(p['at'])}: a {p['side']}"
                + (", closed" if p.get("closed") else ", open")
            )
        if not r.get("positions"):
            lines.append("None yet.")
        return _tail(lines, c, r, r.get("talk") or {}, start)
    lines.append("HIS POSITION")
    lines.append(
        f"{_clock(pos['at'])}: a {pos['side']} from {_num(S.shown_price(c, pos, pos['entry']))}, stop {_num(S.shown_price(c, pos, pos['stop']))}, "
        f"target {_num(S.shown_price(c, pos, pos['target']))} ({abs(pos['target'] - pos['entry']) / abs(pos['entry'] - pos['stop']):.1f} R)."
    )
    if "fill" in pos:
        lines.append(
            f"It filled at {_num(S.shown_price(c, pos, pos['fill']))}, "
            + (
                "when the price traded through his entry"
                if pos.get("plan")
                else "the open of the next minute"
            )
            + ", so its target was "
            + (
                f"{S.filled_r(pos):.1f} R from the fill. Its R is measured from the fill."
                if S.filled_r(pos) is not None
                else "not on the winning side of the fill."
            )
        )
    done = pos.get("closed")
    if done:
        res = {
            "target": "it reached its target",
            "stop": "it reached its stop",
            "no trade": "it never filled",
            "not triggered": "the price never reached his entry by the day's end",
            "void": "the price reached his target before his entry, so the plan was void",
            "open": "it was still open after the weeks played",
        }.get(done["exit"], done["exit"])
        lines.append(
            f"The result: {res}"
            + (
                f", {done['R']:+.2f} R"
                if isinstance(done.get("R"), (int, float))
                else ""
            )
            + f", at {_clock(done['closed_at'])}."
            + (" Played over a gap in the prices." if done.get("gap") else "")
        )
    return _tail(lines, c, r, pos.get("lesson") or {}, start)


def _tail(lines, c, r, talk, start=False):
    """The tools, the day's candles to the moment, the talk so far, and the ask."""
    lines += ["", "THE TOOLS, FOR YOU ONLY (never teach them to him)", tools()]
    lines.append("")
    upto = min(r["moment"], r["end"])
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
