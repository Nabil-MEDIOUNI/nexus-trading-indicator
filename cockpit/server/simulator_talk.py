"""What Claude is given for the lesson talk of one decision (docs/simulator-level4-plan.md step 3).

Only what the trader has seen: the day up to the moment it stands at (the decision's result is shown, so the day has passed
its exit), his reads at the checkpoints, his decision with his why and his answers, the result in R, and the talk so far.
Prices on the chart's scale when the game hides them. Never money, never a fee: R only. Claude discusses the reasoning,
never numbers to mine, and never puts a reason in his mouth."""

import reviews_clock
import simulator_blind as B
import simulator_rounds as S

RULES = """You are the trader's coach in his Simulator. He played a past day blind and made one decision. Its result is
shown to him. Talk it through as reasoning: why this was the entry, what made the stop the point where his story is wrong,
what drew the target, or for a skip what was missing. When you think he read something wrong, say so plainly with the
candles and the reads below as your evidence, and say which candle. Never suggest a reason he did not give: start from his
own words. If his words repeat a saying of his, you may name it on its own line as "A possible saying: ..." in his words,
as a proposal only. Everything is in R, and only in R. Write plain English in short sentences,
with no dash and no semicolon. Answer in under 200 words, and end with one question for him."""

TEACH = """You are the trader's coach in his Simulator. He is teaching freely on a past day, played blind, and you see the
day only up to the moment below: never a later candle. A position of his may still be open, with no result yet. Talk his
reasoning through: why this entry, what makes the stop the point where his story is wrong, what draws the target. When you
think he read something wrong, say so plainly with the candles below as your evidence, and say which candle. Never suggest
a reason he did not give: start from his own words and his drawings. Everything is in R, and only in R. Write plain English
in short sentences, with no dash and no semicolon. Answer in under 150 words, and end with one question for him."""


def _clock(ms):
    return reviews_clock.berlin(ms, day=False)


def _num(v):
    return f"{v:.2f}" if isinstance(v, (int, float)) else str(v)


def _candles(g, r, upto):
    """The day's 15 minute candles from 07:00 to the moment, as the chart shows them, one line each."""
    start = S.day_bounds(r["date"])[0]
    try:
        rows = [
            x for x in B.fetch(r["coin"], "15m", start, upto) if x[0] + 15 * S.M <= upto
        ]
        base = B.day_base(B.minutes(r["coin"], start - B.DAY, start), start)
        if g["config"]["blindness"]["prices_as_percent"] and base:
            rows = B.scale(rows, base)
    except Exception:  # noqa: BLE001 - a talk without candles is still a talk
        return "(no candles)"
    if not rows:
        return "(no candles)"
    return "\n".join(
        f"{_clock(x[0])} open {_num(x[1])} high {_num(x[2])} low {_num(x[3])} close {_num(x[4])}"
        for x in rows
    )


def prompt(g, rid, r, kind, dec, start=False):
    """The whole prompt for Claude's next reply about one decision."""
    lines = [TEACH if r.get("teach") else RULES, "", "THE DAY"]
    lines.append(
        "A past day of a market, its name and date hidden."
        + (
            " Prices read as a percent of the day's 07:00 open (100)."
            if g["config"]["blindness"]["prices_as_percent"]
            else ""
        )
    )
    lines.append("")
    lines.append("HIS READS AT THE CHECKPOINTS")
    for x in sorted(r.get("leans") or [], key=lambda y: y["at"]):
        lines.append(
            f"{_clock(x['at'])}: leans {x['side']}, sure {x.get('sure')}"
            + (f". His words: {x['words']}" if x.get("words") else "")
        )
    lines.append("")
    if kind == "day":  # the day's own talk: what he did so far, then his words
        lines.append("HIS DECISIONS SO FAR")
        for p in r.get("positions") or []:
            lines.append(
                f"{_clock(p['at'])}: a {p['side']}"
                + (", closed" if p.get("closed") else ", open")
            )
        for x in r.get("skips") or []:
            lines.append(f"{_clock(x['at'])}: a skip. His words: {x.get('words')}")
        if not (r.get("positions") or r.get("skips")):
            lines.append("None yet.")
        return _tail(lines, g, r, r.get("talk") or {}, start)
    lines.append("HIS DECISION")
    why = dec.get("why") or {}
    if kind == "position":
        lines.append(
            f"{_clock(dec['at'])}: a {dec['side']} from {_num(S.shown_price(g, dec, dec['entry']))}, stop {_num(S.shown_price(g, dec, dec['stop']))}, "
            f"target {_num(S.shown_price(g, dec, dec['target']))} ({abs(dec['target'] - dec['entry']) / abs(dec['entry'] - dec['stop']):.1f} R)."
        )
    else:
        lines.append(
            f"{_clock(dec['at'])}: he skipped. What was missing, in his words: {dec.get('words')}"
        )
    if why:
        lines.append(
            f"The tools he used: {', '.join(why.get('tools') or [])}. How sure, 1 to 3: {why.get('sure')}."
        )
        lines.append(f"His why, in his words: {why.get('words')}")
    for q, a in zip(
        S.questions(g["id"], rid, dec["at"], kind), dec.get("answers") or []
    ):
        lines.append(f"Asked: {q} He answered: {a}")
    c = dec.get("closed")
    if kind == "position" and c:
        res = {
            "target": "it reached its target",
            "stop": "it reached its stop",
            "no trade": "it never filled",
            "open": "it was still open after the weeks played",
        }.get(c["exit"], c["exit"])
        lines.append(
            f"The result: {res}"
            + (f", {c['R']:+.2f} R" if isinstance(c.get("R"), (int, float)) else "")
            + f", at {_clock(c['closed_at'])}."
            + (" Played over a gap in the prices." if c.get("gap") else "")
        )
    return _tail(lines, g, r, dec.get("lesson") or {}, start)


def _tail(lines, g, r, lesson, start=False):
    """The day's candles to the moment, the talk so far, and the ask."""
    lines.append("")
    lines.append("THE DAY'S 15 MINUTE CANDLES, 07:00 TO NOW")
    lines.append(_candles(g, r, min(r["moment"], r["end"])))
    if lesson.get("said"):
        lines.append("")
        lines.append("THE TALK SO FAR")
        for v in lesson.get("versions") or []:
            lines.append(
                f"(Version {v['n']} began, replacing version {v['replaces']}. His reason: {v['reason']})"
            )
        for x in lesson["said"]:
            lines.append(
                f"{'He' if x['by'] == 'him' else 'You'} (version {x['version']}): {x['words']}"
            )
    lines.append("")
    lines.append(
        "He has not written yet. Open the talk: in two sentences say what you see in what he just did, from the reads and the candles above, then ask him one question."
        if start
        else "Reply to his last words now."
    )
    return "\n".join(lines)
