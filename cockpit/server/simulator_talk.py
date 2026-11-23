"""What Claude is given in the Simulator (docs/simulator.md, The path): the talk of a position or of the day, the reading of
his reasons, the draft of his setups and the check of a trade against a setup.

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


def knows(c):
    """What it has learned of him so far: his reasons with how many trades gave each, and his setups in his words."""
    import simulator_path as P

    p = P.path(c)
    out = ["WHAT YOU LEARNED OF HIM SO FAR (his words)"]
    out += [f"- {x['words']} ({x['trades']} trades)" for x in p["reasons"][:30]] or [
        "Nothing yet."
    ]
    keep = [x for x in p["setups"] if not x["retired"]]
    if keep:
        out.append("HIS SETUPS")
        for x in keep:
            out.append(
                f"{x['name']}: "
                + " ".join(f"{k}: {v}." for k, v in x["parts"].items() if v)
            )
    return out


def _trade_lines(c, r, pos):
    talk = [
        f"{'He' if x['by'] == 'him' else 'You'}: {x['words']}"
        for x in (pos.get("lesson") or {}).get("said") or []
    ]
    return [
        f"A {pos['side']} at {_clock(pos['at'])}, {abs(pos['target'] - pos['entry']) / abs(pos['entry'] - pos['stop']):.1f} R to its target.",
        "THE TALK ABOUT IT",
        *(talk or ["Nothing said."]),
    ]


REASONS = """Below is a trade of this trader and the talk about it. Write the reasons he gave for taking it, in his own words,
shortened to one plain line each. Only reasons he said himself: never add one. When a reason says the same as one of his
earlier reasons listed below, write it with that reason's id so it counts as the same. One line per reason, in this form:
REASON: <id of an earlier reason, or new>: <his words>
Write 1 to 8 lines and nothing else."""


def reasons_prompt(c, r, pos):
    import simulator_path as P

    known = P.path(c)["reasons"]
    lines = [REASONS, "", "HIS EARLIER REASONS"]
    lines += [f"{x['id']}: {x['words']}" for x in known] or ["None yet."]
    lines += ["", "THE TRADE", *_trade_lines(c, r, pos), "", "Write the lines now."]
    return "\n".join(lines)


def parse_reasons(reply, c):
    """[{id or None, words}] from Claude's lines: an id that is not one of his reasons is read as new."""
    import re

    known = c.get("reasons") or {}
    out = []
    for line in str(reply).splitlines():
        m = re.match(
            r"^\W*reason\W*:?\s*(w[0-9a-f]{8}|new)\s*:\s*(.+)$", line.strip(), re.I
        )
        if not m:
            continue
        rid, words = m.group(1).lower(), m.group(2).strip().strip("*").strip()
        if (
            rid in known
        ):  # one he gave before: shown in his earlier words, so what he keeps is what he sees
            words = known[rid]["words"]
        if words:
            out.append({"id": rid if rid in known else None, "words": words[:300]})
    return out[:8]


SETUPS = """Below are this trader's trades, each with the reasons he confirmed in his own words. Group the trades that share
their reasons into setups, as he would. Never invent a reason or a rule: every part is said with his words. A trade that
fits no group stays out. For each setup write a block in this form, with a part left empty when his words say nothing:
SETUP: a short name from his words
CONTEXT: the market around it
WHERE: where and when he looks
ENTRY: what makes him enter
STOP: where the stop goes and why
TARGET: what draws the target
PASS: what makes him pass
TRADES: the trade keys, separated by spaces
Write plain English with no dash and no semicolon."""


def setups_prompt(c):
    import simulator_path as P

    words = {k: v["words"] for k, v in (c.get("reasons") or {}).items()}
    lines = [SETUPS, "", "HIS TRADES"]
    for t in P.trades(c):
        if t["reasons"]:
            res = f"{t['R']:+.1f} R" if t["R"] is not None else "no result"
            lines.append(
                f"{t['key']}: a {t['side']}, {res}. "
                + " ".join(f"{words.get(w, '')}." for w in t["reasons"])
            )
    lines += ["", "Write the blocks now."]
    return "\n".join(lines)


def parse_setups(reply, c):
    """[{name, parts, trades}] from Claude's blocks: only trades of this course, parts cut to their size."""
    import re

    import simulator_path as P

    keys, out, cur = P.trade_keys(c), [], None
    names = {"context", "where", "entry", "stop", "target", "pass", "trades"}
    for line in str(reply).splitlines():
        m = re.match(r"^\W*([a-z]+)\W*:\s*(.*)$", line.strip(), re.I)
        if not m:
            continue
        k, v = m.group(1).lower(), m.group(2).strip().strip("*").strip()
        if k == "setup":
            cur = {
                "name": v[: P.NAME_MAX],
                "parts": {p: "" for p in P.PARTS},
                "trades": [],
            }
            out.append(cur)
        elif cur is not None and k in names:
            if k == "trades":
                cur["trades"] = [x for x in re.split(r"[\s,]+", v) if x in keys]
            else:
                cur["parts"][k] = v[: P.PART_MAX]
    return [x for x in out if x["name"]][:8]


CHECK = """Below is one of this trader's setups, in his words, and a trade he says is this setup, with his own words about
it. Say whether the trade follows the setup as he wrote it: the market around it, where and when he looked, the entry,
the stop, the target, and when he passes. Judge only by his words and the candles up to the trade, never by how it ended.
Answer in two lines:
FOLLOWS: yes or no
NOTE: one plain sentence to him, saying "you" and "your setup", naming the part that differs, or what matched. No dash
and no semicolon."""


def check_prompt(c, r, pos, setup):
    words = {k: v["words"] for k, v in (c.get("reasons") or {}).items()}
    lines = [CHECK, "", f"THE SETUP: {setup['name']}"]
    lines += [f"{k}: {v}" for k, v in setup["parts"].items() if v]
    his = [
        x["words"]
        for x in (pos.get("lesson") or {}).get("said") or []
        if x["by"] == "him"
    ]
    lines += [
        "",
        "THE TRADE",
        f"A {pos['side']} at {_clock(pos['at'])}, {abs(pos['target'] - pos['entry']) / abs(pos['entry'] - pos['stop']):.1f} R to its target.",
        "HIS WORDS ABOUT IT",
        *(his or ["Nothing said yet."]),
    ]
    if pos.get("reasons"):
        lines.append("HIS REASONS")
        lines += [f"- {words.get(w, '')}" for w in pos["reasons"]]
    lines += [
        "",
        "THE DAY'S 15 MINUTE CANDLES, 07:00 TO THE TRADE",
        _candles(c, r, pos["at"]),
        "",
        "Answer now.",
    ]
    return "\n".join(lines)


def parse_check(reply):
    import re

    text = str(reply)
    m = re.search(r"follows\W*:?\s*(yes|no)", text, re.I)
    n = re.search(r"note\W*:?\s*(.+)", text, re.I)
    return {
        "follows": bool(m and m.group(1).lower() == "yes"),
        "note": (n.group(1).strip() if n else "")[:500],
    }


def _tail(lines, c, r, talk, start=False):
    """What the system knows, the day's candles to the moment, the talk so far, and the ask."""
    lines.append("")
    lines += knows(c)
    lines += ["", "THE TOOLS, FOR YOU ONLY (never teach them to him)", tools()]
    lines.append("")
    upto = min(r["moment"], r["end"])
    lines.append("THE 1H CANDLES FROM THE DAY BEFORE TO NOW")
    lines.append(_candles(c, r, upto, "1h", frm=S.day_bounds(r["date"])[0] - B.DAY))
    lines.append("")
    lines.append("THE DAY'S 15 MINUTE CANDLES, 07:00 TO NOW")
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
            frm=max(upto - 3 * 3600000, S.day_bounds(r["date"])[0] - B.DAY),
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


RULE = """You write one of this trader's setups as code, for his system's detector and backtest. The setup is in his own
words below. Write a JavaScript module that finds the trades this setup takes, built only on the kit described below: it
gives what the chart showed at each 5m close, from the Cockpit's own indicators, and never a candle after that close. Use
nothing but the kit: no other require, no file, no network, no clock. Read the chart only through K.closes, K.at and
K.minutes (with an end no later than the close you decide at), never the candle arrays themselves. scan is called once at
each 5m close, with now that close and since the close before: the kit refuses any later time, and to look back you call
K.at with an earlier close. There is no console, no timer and no other module.

Turn each of his parts into a condition the kit can check: the market around it, where and when he looks, what makes him
enter, where the stop goes, what draws the target, and when he passes. Where his words leave a choice open, take the
plainest reading and say it. Never add a condition his words do not hold, and never tune a number to past results.
A trade is a market entry at the 5m close: K.trade({ key, side, t, entry, stop, target, facts }), with entry the close's
price, the stop and the target as prices on the right side of it, and facts his conditions in short words.

Answer in this form and nothing else:
```js
const K = require(KIT);
exports.scan = ({ candles, now, since }) => {
  const out = [];
  for (const { t } of K.closes(candles, since, now)) {
    const f = K.at(candles, t);
    // his conditions here
  }
  return out;
};
```
SAYS: one line for each condition, in plain words he would use, with every number you chose
Write the SAYS lines in plain English with no dash and no semicolon."""


def rule_prompt(c, s, trades, note=None):
    """The whole prompt for a setup's rule: his words, the kit, the tools as the Cockpit computes them, his last note."""
    import os

    kit = ""
    try:
        with open(
            os.path.join(
                os.path.dirname(os.path.abspath(__file__)), "..", "tools", "rule-kit.js"
            ),
            encoding="utf-8",
        ) as f:
            kit = "".join(
                ln
                for ln in f.read().split('"use strict"')[0].splitlines(True)
                if ln.startswith("//")
            )
    except OSError:
        pass
    lines = [RULE, "", f"THE SETUP: {s['name']}"]
    names = {
        "context": "The market around it",
        "where": "Where and when he looks",
        "entry": "What makes him enter",
        "stop": "Where the stop goes",
        "target": "What draws the target",
        "pass": "When he passes",
    }
    lines += [f"{names[k]}: {v}" for k, v in s["parts"].items() if v]
    lines += ["", f"He took {len(trades)} trades of it in the Simulator."]
    if note:
        lines += [
            "",
            "HIS WORDS ON YOUR LAST DRAFT (they stand over your reading)",
            note,
        ]
    lines += [
        "",
        "THE KIT",
        kit,
        "",
        "THE TOOLS AS THE COCKPIT COMPUTES THEM",
        tools(),
        "",
        "Write the module now.",
    ]
    return "\n".join(lines)


def parse_rule(reply):
    """(code, [says]) from Claude's answer: the first js block and the SAYS lines after it."""
    import re

    text = str(reply)
    m = re.search(r"```(?:js|javascript)?\s*\n(.*?)```", text, re.S)
    code = m.group(1).strip() if m else ""
    rest = text[m.end() :] if m else text
    says = []
    for line in rest.splitlines():
        k = re.match(r"^\W*says\W*:?\s*(.+)$", line.strip(), re.I)
        if k and k.group(1).strip():
            import reviews_replies

            says.append(
                reviews_replies.plain_text(k.group(1).strip())[:300]
            )  # words he reads: made plain
    return code, says[:20]
