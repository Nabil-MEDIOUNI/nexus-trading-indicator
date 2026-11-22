"""What Claude is given for the talk of a position or of the day (docs/simulator-teach-plan.md).

Only what the trader has seen: the day up to the moment it stands at (its 15 minute candles, and the 1H candles from the
day before on, so a level of the days before is in view), his positions, and the talk so far. Prices on the
chart's scale when the course hides them. Never money, never a fee: R only. Claude discusses the reasoning, never numbers to
mine, and never puts a reason in his mouth."""

import reviews_clock
import simulator_blind as B
import simulator_rounds as S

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


def _candles(c, r, upto, tf="15m", frm=None):
    """The candles of tf closed by the moment, from 07:00 (or from `frm`), as the chart shows them, one line each."""
    start = S.day_bounds(r["date"])[0]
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
            " Prices read as a percent of the day's 07:00 open (100)."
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
            f"It filled at {_num(S.shown_price(c, pos, pos['fill']))}, the open of the next minute, so its target was "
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


def knows(c, r):
    """What the system knows, for Claude to ask about: the readings he confirmed on the day and the open gaps of the map.
    Only what is kept already: the talk never waits on a facts read."""
    import simulator_knowledge as K

    out = [
        "WHAT IT KNOWS",
        'His marks are his drawings. Each line after "The system read" is the system\'s reading of the chart where he drew'
        " it: the tool, the session and the 4H direction there are the system's words, never his. Only the words after"
        ' "He named it" are his own. Never say he marked or read the 4H unless his own words say so.',
    ]
    answers = sorted(K.live_answers(r).values(), key=lambda a: a["n"])
    for a in answers:
        if a["answer"] == "yes":
            out.append(f"The system read: {a.get('said')} He confirmed that reading.")
        else:
            out.append(
                f"The system read: {a.get('said')} He said it is something else. He named it: {a.get('words')}."
            )
    if not answers:
        out.append("He confirmed no reading of his drawings today.")
    try:
        gaps = [g for x in K.knowledge(c, reads=0)["items"] for g in x["gaps"]]
    except Exception:  # noqa: BLE001 - a talk without the map is still a talk
        gaps = []
    out += corrections(c)
    if gaps:
        out.append("Open gaps, situations his days showed where he marked nothing:")
        out += gaps[:8]
        out.append(
            "When the day shows one of these, ask him what he sees there. Never tell him what to mark."
        )
    return out


def corrections(c):
    """His corrections of the reviews, newest first per item: they stand over any reading of Claude's."""
    import simulator_knowledge as K

    words = K.his_words(c)
    if not words:
        return []
    names, _ = K.names_and_order(c, K.observations(c))
    out = [
        "HIS CORRECTIONS OF WHAT YOU UNDERSTOOD, NEWEST FIRST (they stand over your reading)"
    ]
    for item, said in words.items():
        for x in said:
            out.append(f"{K.name_of(item, names=names)}: {x['words']}")
    return out


REVIEW = """You are the trader's coach in his Simulator. He marks past days, played blind, and confirms how each of his
drawings was read. Below is everything he confirmed, item by item, summed up: how many, by session and 4H, by timeframe,
and his own words. The items are counted as the knowledge map counts them: each block below is one item of the map with
its own count. Never say two items are counted together or merged, even when he asked for it: say the map still keeps them
apart. The session and the 4H direction are the system's reading of the chart, never his words. Write a recap
of what you understood, for him to correct. For each item below, write one block of three lines, in this form:
ITEM: the item's key, as written below
SAYS: one or two plain sentences of what you understood: where he marks it, in which sessions and with which 4H direction,
and his own words for it
ASKS: one question about the point you are least sure of
Write a block for each item below and for no other. Say only what the lines show, never a reason he did not give. When he
corrected you before, his correction stands over your reading. Everything is in R, and only in R. Write plain English in
short sentences, with no dash and no semicolon."""


def review_prompt(c):
    """The whole prompt of a review: only what he confirmed and his words, never a candle."""
    import simulator_review as RV

    lines = [REVIEW, "", "WHAT HE CONFIRMED"]
    for item, name, said in RV.summary(c):
        lines.append("")
        lines.append(f"ITEM {item} ({name})")
        lines += said
    fixes = corrections(c)
    if fixes:
        lines.append("")
        lines += fixes
    lines.append("")
    lines.append("Write the blocks now.")
    return "\n".join(lines)


def _tail(lines, c, r, talk, start=False):
    """What the system knows, the day's candles to the moment, the talk so far, and the ask."""
    lines.append("")
    lines += knows(c, r)
    lines.append("")
    upto = min(r["moment"], r["end"])
    lines.append("THE 1H CANDLES FROM THE DAY BEFORE TO NOW")
    lines.append(_candles(c, r, upto, "1h", frm=S.day_bounds(r["date"])[0] - B.DAY))
    lines.append("")
    lines.append("THE DAY'S 15 MINUTE CANDLES, 07:00 TO NOW")
    lines.append(_candles(c, r, upto))
    if talk.get("said"):
        lines.append("")
        lines.append("THE TALK SO FAR")
        for x in talk["said"]:
            lines.append(f"{'He' if x['by'] == 'him' else 'You'}: {x['words']}")
    lines.append("")
    lines.append(
        "He has not written yet. Open the talk: in two sentences say what you see in what he just did, from the candles above, then ask him one question."
        if start
        else "Reply to his last words now."
    )
    return "\n".join(lines)
