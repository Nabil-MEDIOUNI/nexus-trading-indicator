"""A simulation's ideas (PLAN.md Chapter 3, step 1): he picks a session window and says what he looks for, in his words.
Claude writes it back as an idea card: the condition one part a line, why it should work, what he expects to do with it,
what would make him drop it, and the decision window. Where his words leave a choice open, the card asks him: it never
picks. His answers make the next version of the card.

The card is his: kept in his data beside the simulation (ideas/<id>/card.md), never in the repo (CLAUDE.md: the repo
holds no setups and no trading rules, DECISIONS.md 2026-11-25).

  POST /courses/<id>/ideas                     {window, words}         a new idea, its card written by Claude
  POST /courses/<id>/ideas/<idea>/answers      {answers: [text]}       his answers to the card's questions, a new card
  GET  /courses/<id>/ideas                                             his ideas, each with its newest card

Events: idea.said (his window and words), idea.carded (a card, its version), idea.answered (his answers)."""

import json
import os
import re
import threading

import claude_runner
import simulator_courses as C
from http_utils import HttpError

EVENTS = (
    "idea.said",
    "idea.carded",
    "idea.answered",
    "idea.conditioned",
    "idea.read_back",
    "idea.differed",
    "idea.examples",
    "idea.judged",
    "idea.counted",
    "idea.missed",
    "idea.reworded",
    "idea.count_failed",
    "idea.imported",
    "search.shown",
)
_jobs = {}  # (simulation, idea) -> {"state": "running"} while its count runs
_jobs_lock = threading.Lock()
EDGE_R = 0.20  # PLAN.md Chapter 3: the trades a week passing needs at +0.20R a trade

NEED = 8  # PLAN.md Chapter 3: the condition is confirmed when the platform and he agree on 8 out of 8

# the page's window ids to the engine's killzone names (tools/rule-kit.js kzOf)
KZ = {
    "asia": "Asia",
    "london": "London",
    "after_london": "Out1",
    "ny_am": "NYAM",
    "ny_midday": "Out2",
    "ny_pm": "NYPM",
    "after_ny_pm": "Out3",
}
ALL_DAY = [
    "Asia",
    "London",
    "Out1",
    "NYAM",
    "Out2",
    "NYPM",
    "Out3",
]  # "any": an idea of the higher timeframes
# how often a window opens (plan-additions A1): one a day, or one a value the condition names (a leg, a gap)
OFTEN = {"one a day": None, "one a leg": "leg", "one a gap": "gaps"}

# the parts a card's condition may have, the grammar's own (simulator_conditions.ASK)
PARTS = ("context", "point of interest", "invalidation")

CARD = """WRITE THE IDEA CARD
A trader says what he looks for in one session window of the day, in his words. Write it back as an idea card. Use his
words and nothing else: never add a reason, a filter or a number he did not say. Where his words leave a choice open (which
level, which leg, which timeframe, how long it may wait), do not pick: ask him, one short question each.

HINDSIGHT: a word known only later ("reverses", "fails", "a failed break", "the high of the day") is never a condition.
Split his sentence in two: the part known at the moment is a condition part, the part known later goes in "outcomes",
where it is measured afterwards, never searched for. "The sweep that reverses" is the condition "the sweep" and the
outcome "price reverses after it".

TWO READINGS: when his words fit two different searches (which session's low, a wick or a close), do not pick and do not
blend: give both in "readings", [{"name": "a short name", "condition": [the parts of that reading]}], and leave
"condition" empty. He chooses, after seeing the days they disagree on.

THE FORMAT (JSON, nothing else)
{"name": "a short name, 2 to 5 words",
 "condition": [{"part": "context" | "point of interest" | "invalidation", "words": "one part, in exact words"}],
 "outcomes": ["a part of his words known only later, or none"],
 "why": "who is on the other side of the trade, and why they lose, as he said it, or empty",
 "expect": "what he expects to do with it, as far as he knows now, or empty",
 "drop_if": "what result would make him drop it, or empty",
 "window": {"opens": "the moment a window opens, at a candle's close", "expires": "when it expires"},
 "how_often": "one a day" | "one a leg" | "one a gap",
 "questions": ["a question for each choice his words leave open"]}"""


def _blank(c):
    c.setdefault("ideas", {})
    return c


def fold(c, e):
    _blank(c)
    t, d = e["type"], e["data"]
    iid = str(d.get("idea") or "")
    if t == "search.shown":  # the days a shape search showed him are seen (A10)
        for day in d.get("dates") or []:
            c.setdefault("seen", {})[str(day)] = 1
        return c
    if t == "idea.said":
        c["ideas"][iid] = {
            "id": iid,
            "window": str(d.get("window") or ""),
            "words": str(d.get("words") or ""),
            "said_at": e["berlin"],
            "cards": [],
            "answers": [],
            "condition": None,
            "drawing": d.get("drawing"),
        }
        for day in [d.get("date")] + list(d.get("dates") or []):
            if day:
                c.setdefault("seen", {})[str(day)] = (
                    1  # the days of his drawing are seen (A3)
                )
    elif t == "idea.carded" and iid in c["ideas"]:
        c["ideas"][iid]["cards"].append({**(d.get("card") or {}), "at": e["berlin"]})
    elif t == "idea.conditioned" and iid in c["ideas"]:
        before = c["ideas"][iid].get("condition") or {}
        c["ideas"][iid]["condition"] = {
            "reading": int(before.get("reading") or 0) + 1,
            "card": d.get("card"),
            "parts": d.get("parts") or [],
            "setup": d.get("setup"),
            "problems": d.get("problems") or [],
            "words": d.get("words") or "",
            "broken": d.get("broken") or [],
            "fingerprint": d.get("fingerprint") or fingerprint(d.get("setup")),
            "by": d.get("by"),  # "words" (Claude wrote it) or "form" (his own lines)
            "read_back": bool(
                d.get("read_back")
            ),  # carried by an import of an idea read back
            "at": e["berlin"],
        }
    elif t == "idea.differed" and iid in c["ideas"]:
        c["ideas"][iid]["differ"] = {
            "card": d.get("card"),
            "cases": d.get("cases") or [],
        }
    elif t == "idea.read_back" and iid in c["ideas"]:
        cond = c["ideas"][iid].get("condition")
        if cond and cond.get("reading") == d.get("reading"):
            cond["read_back"] = True
    elif t == "idea.examples" and iid in c["ideas"]:
        c["ideas"][iid]["examples_runs"] = (
            int(c["ideas"][iid].get("examples_runs") or 0) + 1
        )
        c["ideas"][iid]["examples"] = {
            "condition": d.get("condition"),
            "reading": d.get("reading"),
            "cases": d.get("cases") or [],
            "at": e["berlin"],
        }
        for x in d.get("cases") or []:
            if x.get("date"):
                # a day shown as an example is seen: never served blind (PLAN.md Chapter 3)
                c.setdefault("seen", {})[str(x["date"])] = 1
    elif t == "idea.judged" and iid in c["ideas"]:
        i = c["ideas"][iid]
        i["judged"] = {
            "condition": d.get("condition"),
            "reading": d.get("reading"),
            "verdicts": d.get("verdicts") or [],
            "agreed": d.get("agreed", 0),
            "of": d.get("of", 0),
            "confirmed": bool(d.get("confirmed")),
            "at": e["berlin"],
        }
        # each example he judged is kept as a fixture: in for a yes, out for a no (plan-additions A4)
        fx = i.setdefault("fixtures", [])
        for v in d.get("verdicts") or []:
            fx[:] = [
                f for f in fx if (f["coin"], f["t"]) != (v.get("coin"), v.get("t"))
            ]
            fx.append(
                {
                    "coin": v.get("coin"),
                    "t": v.get("t"),
                    "want": "in" if v.get("yes") else "out",
                    "why": v.get("why") or "",
                }
            )
    elif t == "idea.counted" and iid in c["ideas"]:
        c["ideas"][iid]["count"] = {
            "condition": d.get("condition"),
            "parts": d.get("parts") or {},
            "enough": d.get("enough") or {},
            "at": e["berlin"],
        }
    elif t == "idea.imported" and iid in c["ideas"]:
        # carried from the Search page (A9): every example he judged there, kept as a fixture here too
        c["ideas"][iid]["from"] = d.get("from")
        c["ideas"][iid]["fixtures"] = list(d.get("fixtures") or [])
    elif t == "idea.count_failed" and iid in c["ideas"]:
        c["ideas"][iid]["count_failed"] = {
            "why": str(d.get("why") or ""),
            "at": e["berlin"],
        }
    elif t == "idea.missed" and iid in c["ideas"]:
        c["ideas"][iid]["missed"] = {
            "coin": d.get("coin"),
            "t": d.get("t"),
            "answer": d.get("answer") or {},
            "at": e["berlin"],
        }
        if d.get("date"):
            c.setdefault("seen", {})[str(d["date"])] = 1  # a day he opens is seen (A3)
    elif t == "idea.reworded" and iid in c["ideas"]:
        c["ideas"][iid]["words"] = str(d.get("words") or c["ideas"][iid]["words"])
        c["ideas"][iid][
            "answers"
        ] = []  # the questions of the words before are not his answers to the new ones
    elif t == "idea.answered" and iid in c["ideas"]:
        c["ideas"][iid]["answers"].append(
            {"questions": d.get("questions") or [], "answers": d.get("answers") or []}
        )
    return c


def _parts_of(raw):
    return [
        {"part": x.get("part"), "words": str(x.get("words") or "").strip()}
        for x in raw or []
        if isinstance(x, dict)
        and x.get("part") in PARTS
        and str(x.get("words") or "").strip()
    ]


READING_Q = "Which reading is yours?"


def fingerprint(setup):
    """The condition's own fingerprint: the same condition, the same print, in the Search page or a simulation."""
    import hashlib

    if not setup:
        return None
    return hashlib.sha256(json.dumps(setup, sort_keys=True).encode()).hexdigest()[:16]


# words known only later (UPDATE-1.md Chapter 16, Part 1): never a condition, whatever Claude wrote. A part that holds one
# is moved to the card's outcomes, measured afterwards by Paths. "The high of the day" is the day's final high, not today's
# high so far (the day fact)
HINDSIGHT = re.compile(
    r"\b(revers(e|es|ed|al|ing)|fail(s|ed|ure|ing)?|(high|low|top|bottom) of the day|turns? out|ends? up|eventually"
    r"|in the end|afterwards)\b",
    re.I,
)


def hindsight_of(words):
    """The hindsight word in a part's words, or None."""
    m = HINDSIGHT.search(str(words or ""))
    return m.group(0) if m else None


def card_of(text):
    """The card from Claude's answer, every field checked: a card that cannot be read is refused, never kept half."""
    t = str(text).strip()
    j = t[t.find("{") : t.rfind("}") + 1] if "{" in t else ""
    try:
        got = json.loads(j)
    except ValueError:
        return None
    if not isinstance(got, dict):
        return None
    cond = [
        {"part": x.get("part"), "words": str(x.get("words") or "").strip()}
        for x in got.get("condition") or []
        if isinstance(x, dict)
        and x.get("part") in PARTS
        and str(x.get("words") or "").strip()
    ]
    name = str(got.get("name") or "").strip()[:40]
    win = got.get("window") if isinstance(got.get("window"), dict) else {}
    # readings of a drawing (plan-additions A3): where more than one fits, each with its own parts, and he picks one
    readings = [
        {
            "name": str(r.get("name") or "").strip()[:60],
            "condition": _parts_of(r.get("condition")),
        }
        for r in got.get("readings") or []
        if isinstance(r, dict) and _parts_of(r.get("condition"))
    ]
    if len(readings) >= 2 and not cond:
        cond = readings[0]["condition"]
    # hindsight: a part known only later leaves the condition for the outcomes, said with its word
    outcomes = [str(x).strip() for x in got.get("outcomes") or [] if str(x).strip()]
    later = [x for x in cond if hindsight_of(x["words"])]
    outcomes += [x["words"] for x in later if x["words"] not in outcomes]
    cond = [x for x in cond if x not in later]
    if not name or (not cond and not later):
        return None
    return {
        "name": name,
        "condition": cond,
        "outcomes": outcomes,
        "hindsight": [
            {"words": x["words"], "word": hindsight_of(x["words"])} for x in later
        ],
        "why": str(got.get("why") or "").strip(),
        "expect": str(got.get("expect") or "").strip(),
        "drop_if": str(got.get("drop_if") or "").strip(),
        "window": {
            "opens": str(win.get("opens") or "").strip(),
            "expires": str(win.get("expires") or "").strip(),
        },
        "how_often": got.get("how_often")
        if got.get("how_often") in OFTEN
        else "one a day",
        "questions": (
            [READING_Q]
            if len(readings) >= 2
            else [str(q).strip() for q in got.get("questions") or [] if str(q).strip()][
                :8
            ]
        ),
        **({"readings": readings} if len(readings) >= 2 else {}),
    }


def _ask(window, words, earlier=None):
    lines = [CARD, "", f"THE WINDOW: {window}", f"HIS WORDS: {words}"]
    for a in earlier or []:
        for q, ans in zip(a["questions"], a["answers"]):
            lines += ["", f"YOU ASKED: {q}", f"HE ANSWERED: {ans}"]
    lines += ["", "ANSWER: the JSON of the card"]
    try:
        text = claude_runner.ask_claude("\n".join(lines))
    except HttpError as e:
        raise C.Problem(
            409
            if e.code in ("stopped", "claude-off")
            else 502,  # Claude switched off is said, never a failure (review 5, L3)
            e.code if e.code in ("stopped", "claude-off") else "claude-unavailable",
            "Claude did not answer",
            f"{e.message} Nothing was written.",
        ) from None
    card = card_of(text)
    if card is None:
        raise C.Problem(
            502,
            "card-unreadable",
            "The card could not be read",
            "Claude's answer was not a card. Nothing was written. Try again.",
        )
    hindsight_only(card)
    return card


def hindsight_only(card):
    """Every part of his words is known only later: nothing is left to search for at the moment. Refused, said why."""
    if not card["condition"]:
        said = ", ".join(f'"{x["word"]}"' for x in card["hindsight"])
        raise C.Problem(
            422,
            "hindsight-only",
            "Known only later",
            f"Every part of it is known only later ({said}). Say what you see at the moment, and what you expect after"
            " it becomes an outcome to measure.",
        )


def card_md(idea, card):
    """The card as he reads it, in his data: plain words, one part a line."""
    out = [
        f"# {card['name']}",
        "",
        f"Window: {idea['window']}",
        f"In his words: {idea['words']}",
        "",
        "## The condition",
        "",
    ]
    out += [f"- {x['part'].capitalize()}: {x['words']}" for x in card["condition"]]
    for title, key in (
        ("Why it should work", "why"),
        ("What he expects to do with it", "expect"),
        ("What would make him drop it", "drop_if"),
    ):
        out += ["", f"## {title}", "", card[key] or "Not known yet."]
    out += [
        "",
        "## The decision window",
        "",
        f"- Opens: {card['window']['opens'] or 'Not said yet.'}",
        f"- Expires: {card['window']['expires'] or 'Not said yet.'}",
    ]
    if card["questions"]:
        out += ["", "## Open questions", ""] + [f"- {q}" for q in card["questions"]]
    return "\n".join(out) + "\n"


def _write_card(cid, idea, card):
    folder = os.path.join(C.ROOT, cid, "ideas", idea["id"])
    os.makedirs(folder, exist_ok=True)
    tmp = os.path.join(folder, "card.md.part")
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write(card_md(idea, card))
    os.replace(tmp, os.path.join(folder, "card.md"))


def _count_view(n):
    if not n:
        return n
    parts = {
        k: (
            {kk: vv for kk, vv in v.items() if kk != "moments"}
            if isinstance(v, dict)
            else v
        )
        for k, v in (n.get("parts") or {}).items()
    }
    return {**n, "parts": parts}


def window_choices(c, iid, seen):
    """The windows of his idea a session may serve (PLAN.md Chapter 4): from its count on the confirmed reading standing
    now, Study only, on the simulation's markets, never on a day seen anywhere. [(coin, date, t)]"""
    import datetime
    from zoneinfo import ZoneInfo

    import simulator_rounds as S

    idea = _blank(c)["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    cond, j, n = (
        idea.get("condition") or {},
        idea.get("judged") or {},
        idea.get("count") or {},
    )
    if not (
        j.get("confirmed")
        and j.get("reading") == cond.get("reading")
        and cond.get("card") == len(idea["cards"])
    ):
        raise C.Problem(
            409,
            "confirm-first",
            "Confirm it first",
            "Its windows are served once its condition is confirmed.",
        )
    windows = ((n.get("parts") or {}).get("study") or {}).get("moments")
    if windows is None or n.get("condition") != cond.get("card"):
        raise C.Problem(
            409,
            "count-first",
            "Count it first",
            "Count its windows first: a session serves from them.",
        )
    # the days a blind day could be dealt from: the simulation's own rules (its markets, weekends, the share of readable
    # minutes, the watched live date, no clock change day, Study, unseen), so a window keeps every one (the review of
    # Chapter 4, M2)
    dealable = set(S.candidates(c, "windows", seen)[0])
    day_from = S.day_from(c)
    out = []
    for coin, t in windows:
        day = (
            datetime.datetime.fromtimestamp(t / 1000, datetime.timezone.utc)
            .astimezone(ZoneInfo("Europe/Berlin"))
            .date()
            .isoformat()
        )
        start, end = S.day_bounds(day, day_from)
        # inside the day as the simulation counts it: a window before its first hour is never opened late (M1)
        if (coin, day) in dealable and start <= t < end:
            out.append((coin, day, t))
    return out


def _judged_set(i):
    """True when he judged the examples shown now: his verdicts name the same cases, in the same order."""
    ex = (i.get("examples") or {}).get("cases") or []
    v = (i.get("judged") or {}).get("verdicts") or []
    return bool(ex) and [(x["coin"], x["t"]) for x in ex] == [
        (x.get("coin"), x.get("t")) for x in v
    ]


def view(c):
    _blank(c)
    out = []
    for iid in sorted(c["ideas"], key=lambda k: int(k[1:]) if k[1:].isdigit() else 0):
        i = c["ideas"][iid]
        out.append(
            {
                "id": iid,
                "window": i["window"],
                "words": i["words"],
                "drawing": i.get("drawing"),
                "from": i.get("from"),
                "said_at": i["said_at"],
                "card": i["cards"][-1] if i["cards"] else None,
                "version": len(i["cards"]),
                # where its two readings disagree, for the card they belong to only
                "differ": (i.get("differ") or {}).get("cases")
                if (i.get("differ") or {}).get("card") == len(i["cards"])
                else None,
                # its examples: each a real case with its market and moment, shown cut there (its day is seen)
                # its examples: each a real case with its market and moment. What the system says of each (its kind, the
                # part a near miss fails) stays off the answer until he judged that set (the review of Chapter 3, M3)
                "examples": [
                    {
                        "n": n,
                        "t": x["t"],
                        "coin": x["coin"],
                        **(
                            {"kind": x["kind"], "failed": x.get("failed")}
                            if _judged_set(i)
                            else {}
                        ),
                    }
                    for n, x in enumerate((i.get("examples") or {}).get("cases") or [])
                ],
                "judged": i.get("judged"),
                "count": _count_view(i.get("count")),
                "missed": i.get("missed"),
                # a count that failed after the last one asked: its reason
                "count_failed": i.get("count_failed")
                if (i.get("count_failed") or {}).get("at", "")
                > (i.get("count") or {}).get("at", "")
                else None,
                "counting": (c["id"], iid) in _jobs,
                "fixtures": len(i.get("fixtures") or []),
                # its condition, for the card it was read from: a newer card makes it out of date
                "condition": (
                    {
                        **i["condition"],
                        "out_of_date": i["condition"]["card"] != len(i["cards"]),
                    }
                    if i.get("condition")
                    else None
                ),
            }
        )
    return {"ideas": out, "missing": missing_of(c)}


def missing_of(c):
    """The concepts the engine cannot check yet (UPDATE-1.md Chapter 16, Part 1): each part of his words that waits on a
    fact the engine lacks, named as missing, never swapped for something close. One entry a missing fact, with the ideas
    that wait on it. A new detector comes with its own tests."""
    got = {}
    for iid in sorted(c["ideas"]):
        i = c["ideas"][iid]
        cond, name = (
            i.get("condition") or {},
            (i["cards"][-1]["name"] if i["cards"] else iid),
        )
        for x in cond.get("parts") or []:
            if not x.get("gap"):
                continue
            e = got.setdefault(
                x["gap"], {"missing": x["gap"], "words": [], "ideas": []}
            )
            if x["words"] not in e["words"]:
                e["words"].append(x["words"])
            if name not in e["ideas"]:
                e["ideas"].append(name)
    return list(got.values())


WINDOWS = (
    "asia",
    "london",
    "after_london",
    "ny_am",
    "ny_midday",
    "ny_pm",
    "after_ny_pm",
    "any",
)


def _new(c, key, body):
    window, words = body.get("window"), str(body.get("words") or "").strip()
    errors = []
    if window not in WINDOWS:
        errors.append({"pointer": "/window", "detail": "one of the session windows"})
    if not words or len(words) > 2000:
        errors.append(
            {"pointer": "/words", "detail": "your words, 1 to 2000 characters"}
        )
    if errors:
        raise C.Problem(
            422, "invalid", "A value is not allowed", errors[0]["detail"], errors
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 201, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    card = _ask(
        window, words
    )  # Claude first: nothing is written when it does not answer
    with C.LOG.hold(cid):
        now = _blank(C.course(cid))
        iid = f"i{len(now['ideas']) + 1}"
        C._write(cid, key, "idea.said", {"idea": iid, "window": window, "words": words})
        C._write(
            cid, f"{C.SERVER_KEY}card|{key}", "idea.carded", {"idea": iid, "card": card}
        )
        idea = _blank(C.course(cid))["ideas"][iid]
        _write_card(cid, idea, card)
    return 201, {}, view(_blank(C.course(cid)))


def _answers(c, iid, key, body):
    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    asked = (idea["cards"][-1] if idea["cards"] else {}).get("questions") or []
    got = body.get("answers")
    if not asked:
        raise C.Problem(
            409, "no-question", "Nothing is asked", "The card asks no question now."
        )
    if (
        not isinstance(got, list)
        or len(got) != len(asked)
        or not all(str(a).strip() for a in got)
    ):
        raise C.Problem(
            422,
            "invalid",
            "A value is not allowed",
            f"one answer for each of the {len(asked)} questions",
            [
                {
                    "pointer": "/answers",
                    "detail": f"one answer for each of the {len(asked)} questions",
                }
            ],
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    last = idea["cards"][-1]
    if last.get("readings") and asked == [READING_Q]:
        pick = str(got[0]).strip()
        n = int(pick) - 1 if pick.isdigit() else -1
        if not 0 <= n < len(last["readings"]):
            raise C.Problem(
                422,
                "invalid",
                "A value is not allowed",
                f"a reading from 1 to {len(last['readings'])}",
                [
                    {
                        "pointer": "/answers/0",
                        "detail": f"a reading from 1 to {len(last['readings'])}",
                    }
                ],
            )
        r = last["readings"][n]
        card = {
            **{k: v for k, v in last.items() if k not in ("readings", "at")},
            "condition": r["condition"],
            "name": r["name"] or last["name"],
            "questions": [],
        }
        with C.LOG.hold(cid):
            C._write(
                cid,
                key,
                "idea.answered",
                {"idea": iid, "questions": asked, "answers": [pick]},
            )
            C._write(
                cid,
                f"{C.SERVER_KEY}card|{key}",
                "idea.carded",
                {"idea": iid, "card": card},
            )
            _write_card(cid, _blank(C.course(cid))["ideas"][iid], card)
        return 200, {}, view(_blank(C.course(cid)))
    earlier = idea["answers"] + [
        {"questions": asked, "answers": [str(a).strip() for a in got]}
    ]
    card = _ask(idea["window"], idea["words"], earlier)
    with C.LOG.hold(cid):
        C._write(
            cid,
            key,
            "idea.answered",
            {"idea": iid, "questions": asked, "answers": [str(a).strip() for a in got]},
        )
        C._write(
            cid, f"{C.SERVER_KEY}card|{key}", "idea.carded", {"idea": iid, "card": card}
        )
        _write_card(cid, _blank(C.course(cid))["ideas"][iid], card)
    return 200, {}, view(_blank(C.course(cid)))


def _first_ref(steps, fact):
    for st in steps:
        for ch in st.get("checks") or []:
            for c in ch.get("any") or [ch]:
                r = c.get("ref") or {}
                if r.get("fact") == fact:
                    return {k: v for k, v in r.items() if k != "field"}
    return None


def _form(c, key, body):
    """POST /courses/<id>/ideas/form {window, name, how_often?, parts: [{part, condition}]}: an idea built from the form,
    with no AI (PLAN.md Chapter 5, "With AI switched off I can still walk the whole cycle", Update 1 c16-002). Each
    part's line is the reader's own (tools/condition-reader.js), checked and said back by it as Claude's are. The card is
    written by code from the reader's words, with no open question: the form leaves no choice open. Then the same
    assembly as an idea told in words. A part the engine cannot check refuses the form whole, with what it lacks."""
    import simulator_conditions as K

    window, name = body.get("window"), str(body.get("name") or "").strip()
    parts = body.get("parts")
    how = body.get("how_often") or "one a day"
    errors = []
    if window not in WINDOWS:
        errors.append({"pointer": "/window", "detail": "one of the session windows"})
    if not 1 <= len(name) <= 40:
        errors.append({"pointer": "/name", "detail": "a name, 1 to 40 characters"})
    if how not in OFTEN:
        errors.append({"pointer": "/how_often", "detail": " or ".join(OFTEN)})
    if (
        not isinstance(parts, list)
        or not parts
        or len(parts) > 6
        or any(
            not isinstance(x, dict)
            or x.get("part") not in PARTS
            or not isinstance(x.get("condition"), dict)
            for x in parts
        )
    ):
        errors.append(
            {
                "pointer": "/parts",
                "detail": f"1 to 6 parts, each one of {', '.join(PARTS)} with its condition",
            }
        )
    if errors:
        raise C.Problem(
            422, "invalid", "A value is not allowed", errors[0]["detail"], errors
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 201, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    known, said = [], []
    for x in parts:
        cond, words, gap = K.proposal(x["part"], json.dumps(x["condition"]), known)
        if gap:
            raise C.Problem(
                422,
                "invalid",
                "A value is not allowed",
                f"{x['part']}: {gap}",
                [{"pointer": "/parts", "detail": gap}],
            )
        said.append({"part": x["part"], "words": words, "condition": cond})
        known += [k for st in cond.get("steps") or [] for k in (st.get("keep") or {})]
    card = {
        "name": name,
        "condition": [{"part": x["part"], "words": x["words"]} for x in said],
        "why": "",
        "expect": "",
        "drop_if": "",
        "window": {"opens": "", "expires": ""},
        "how_often": how,
        "questions": [],
    }
    with C.LOG.hold(cid):
        now = _blank(C.course(cid))
        iid = f"i{len(now['ideas']) + 1}"
        C._write(
            cid,
            key,
            "idea.said",
            {
                "idea": iid,
                "window": window,
                "words": " ".join(x["words"] for x in said),
                "form": True,
            },
        )
        C._write(
            cid, f"{C.SERVER_KEY}card|{key}", "idea.carded", {"idea": iid, "card": card}
        )
        _write_card(cid, _blank(C.course(cid))["ideas"][iid], card)
    given = [x["condition"] for x in said]
    _, headers, out = _condition(_blank(C.course(cid)), iid, f"{key}|cond", given=given)
    return 201, headers, out  # a new idea


def _condition(c, iid, key, given=None):
    """The card's parts read into one condition by the writer of lines (simulator_conditions ask and proposal), each
    checked and said back by the reader, then assembled as an idea in the reader's windows mode. A part the engine cannot
    check yet says what it lacks: the idea waits for it, nothing is approximated."""
    import simulator_conditions as K

    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    card = idea["cards"][-1] if idea["cards"] else None
    if not card:
        raise C.Problem(409, "no-card", "No card yet", "The idea has no card to read.")
    if card["questions"]:
        raise C.Problem(
            409,
            "questions-open",
            "Its questions first",
            "Answer the card's questions first: a choice your words leave open is yours to make.",
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    parts, lines, known = [], [], []
    for n, x in enumerate(card["condition"]):
        # from the form, the reader's own line; told in words, the line Claude writes from them
        text = (
            json.dumps(given[n])
            if given is not None
            else K.ask(x["part"], x["words"], known)
        )
        cond, said, gap = K.proposal(x["part"], text, known)
        parts.append(
            {
                "part": x["part"],
                "words": x["words"],
                "condition": cond,
                "said": said,
                "gap": gap,
            }
        )
        if cond:
            lines.append({"part": x["part"], "condition": cond})
            known += [
                k for st in cond.get("steps") or [] for k in (st.get("keep") or {})
            ]
    got = {"idea": None, "problems": [], "words": ""}
    if not any(x["gap"] for x in parts):
        bind = ALL_DAY if idea["window"] == "any" else [KZ[idea["window"]]]
        got = K.reader({"do": "idea", "windows": bind, "lines": lines})
        # one a leg or one a gap: the first leg or gap its condition names gives the window's name, its moment
        fact = OFTEN.get(card.get("how_often") or "one a day")
        if fact and got["idea"]:
            ref = _first_ref(got["idea"]["steps"], fact)
            if ref:
                got["idea"]["once"] = {**ref, "field": "at"}
            else:
                got["problems"] = got["problems"] + [
                    f"it opens {card['how_often']}, but names no {fact}"
                ]
    # his examples kept as fixtures: the new reading must still open on each he confirmed and on none he refused
    broken = []
    if got["idea"] and not got["problems"] and idea.get("fixtures"):
        broken = K.reader(
            {"do": "fixtures", "idea": got["idea"], "fixtures": idea["fixtures"]},
            timeout=300,
        )["broken"]
    with C.LOG.hold(cid):
        C._write(
            cid,
            key,
            "idea.conditioned",
            {
                "idea": iid,
                "card": len(idea["cards"]),
                "parts": parts,
                "setup": got["idea"] if not got["problems"] else None,
                "problems": got["problems"],
                "words": got["words"],
                "broken": broken,
                "by": "form" if given is not None else "words",
            },
        )
    return 200, {}, view(_blank(C.course(cid)))


def _verdicts(c, iid, key, body):
    """His yes or no on each example, with why. The platform's own answer is in for a clear case or an edge case, out
    for a near miss: he agrees when his yes or no says the same. Confirmed at 8 of 8. A no where the platform said in
    (or a yes where it said out) is a disagreement: the wording changes, and a fresh set is shown (PLAN.md Chapter 3)."""
    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    ex = idea.get("examples")
    if not ex or not ex["cases"]:
        raise C.Problem(
            409, "examples-first", "Its examples first", "Ask for its examples first."
        )
    cond = idea.get("condition") or {}
    if ex.get("reading") != cond.get("reading") or cond.get("card") != len(
        idea["cards"]
    ):
        raise C.Problem(
            409,
            "examples-out-of-date",
            "These examples are of an earlier reading",
            "Your card or its condition changed since these were shown. See a fresh set.",
        )
    if _judged_set(idea):
        raise C.Problem(
            409,
            "judged-already",
            "You judged this set",
            "To judge again, see a fresh set.",
        )
    got = body.get("verdicts")
    cases = ex["cases"]
    ok = (
        isinstance(got, list)
        and len(got) == len(cases)
        and all(
            isinstance(v, dict)
            and isinstance(v.get("yes"), bool)
            and str(v.get("why") or "").strip()
            for v in got
        )
    )
    if not ok:
        raise C.Problem(
            422,
            "invalid",
            "A value is not allowed",
            f"a yes or no and why for each of the {len(cases)} examples",
            [
                {
                    "pointer": "/verdicts",
                    "detail": f"a yes or no and why for each of the {len(cases)} examples",
                }
            ],
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    verdicts = []
    for x, v in zip(cases, got):
        said_in = x["kind"] in ("clear", "edge")
        verdicts.append(
            {
                "coin": x["coin"],
                "t": x["t"],
                "kind": x["kind"],
                "failed": x.get("failed"),
                "yes": v["yes"],
                "why": str(v["why"]).strip()[:500],
                "agree": v["yes"] == said_in,
            }
        )
    agreed = sum(1 for v in verdicts if v["agree"])
    with C.LOG.hold(cid):
        C._write(
            cid,
            key,
            "idea.judged",
            {
                "idea": iid,
                "condition": (idea.get("condition") or {}).get("card"),
                "reading": (idea.get("condition") or {}).get("reading"),
                "verdicts": verdicts,
                "agreed": agreed,
                "of": len(verdicts),
                "confirmed": len(verdicts) >= NEED and agreed == len(verdicts),
            },
        )
    return 200, {}, view(_blank(C.course(cid)))


def enough(c, study):
    """Whether the windows can carry an account (PLAN.md Chapter 3): the trades passing needs at +0.20R a trade, from the
    copy of his rules saved with the simulation, and the weeks it takes taking every window, and taking 4 in 10. His own
    target time is not in his settings yet, so the page says the weeks and passes no verdict."""
    import settings_store

    r = c.get("rules") or {}
    if not r:
        s = settings_store.load_settings()
        r = {"passPct": s["account"]["passPct"], "riskPct": s["riskPct"]}
    need = round(float(r["passPct"]) / float(r["riskPct"]) / EDGE_R)
    a_week = study.get("a_week") or 0
    return {
        "trades_needed": need,
        "a_week": a_week,
        "weeks_every": round(need / a_week, 1) if a_week else None,
        "weeks_four_in_ten": round(need / (0.4 * a_week), 1) if a_week else None,
    }


def _count_job(cid, iid, key, q, card):
    import simulator_conditions as K

    try:
        try:
            got = K.reader(q, timeout=6 * 3600)
        except (
            Exception
        ) as e:  # said on the card, never a silent end (the review of Chapter 3, M8)
            why = getattr(e, "detail", None) or str(e) or "The count stopped."
            with C.LOG.hold(cid):
                if _blank(C.course(cid))["status"] == "locked":
                    C._write(
                        cid,
                        f"{C.SERVER_KEY}countfail|{key}",
                        "idea.count_failed",
                        {"idea": iid, "why": str(why)[:300]},
                    )
            return
        with C.LOG.hold(cid):
            c = _blank(C.course(cid))
            if c["status"] != "locked":
                return  # retired or made a system while it counted: kept as it was
            C._write(
                cid,
                f"{C.SERVER_KEY}count|{key}",
                "idea.counted",
                {
                    "idea": iid,
                    "condition": card,
                    "parts": got,
                    "enough": enough(c, got["study"]),
                },
            )
    finally:
        with _jobs_lock:
            _jobs.pop((cid, iid), None)


def _count(c, iid, key):
    """Its windows counted on every market of the simulation and every part of the history, in the background: Study in
    full, Check and the Exam their counts only (PLAN.md Chapter 3 step 4). Only once the condition is confirmed."""
    import history_split
    import readable_days
    import simulator_conditions as K
    import simulator_rounds as S

    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    j, cond = idea.get("judged") or {}, idea.get("condition") or {}
    if cond.get("broken"):
        raise C.Problem(
            409,
            "loses-examples",
            "It loses examples you judged",
            "This reading of the condition loses examples you judged. Change your words, or read it again.",
        )
    if (
        j.get("confirmed")
        and cond.get("card") == len(idea["cards"])
        and j.get("reading") != cond.get("reading")
    ):
        raise C.Problem(
            409,
            "confirm-first",
            "Confirm it first",
            "The condition was read again since you confirmed it: confirm this reading on a fresh set.",
        )
    if not j.get("confirmed") or cond.get("card") != len(idea["cards"]):
        raise C.Problem(
            409,
            "confirm-first",
            "Confirm it first",
            "Its condition is confirmed when you and the system agree on 8 of 8 examples.",
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 202, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    sp = K.span(c)
    mine = set(c.get("markets") or sp)
    sp = {k: v for k, v in sp.items() if k in mine}
    if not sp:
        raise C.Problem(
            409,
            "no-history",
            "No history",
            "No market of this simulation has readable days.",
        )
    to = min(history_split.exam_dates()[1], S.TODAY())
    q = {
        "do": "ideaCount",
        "idea": idea["condition"]["setup"],
        "markets": sorted(sp),
        "from": readable_days.midnight(min(a for a, _ in sp.values())),
        "to": readable_days.midnight(to),
    }
    with _jobs_lock:
        if (cid, iid) in _jobs:
            raise C.Problem(
                409, "count-running", "It is counting", "Wait for the count to end."
            )
        _jobs[(cid, iid)] = {"state": "running"}
    with C.LOG.hold(cid):
        C._write(cid, key, "idea.count_asked", {"idea": iid})
    threading.Thread(
        target=_count_job,
        args=(cid, iid, key, q, idea["condition"]["card"]),
        daemon=True,
        name=f"idea-count-{iid}",
    ).start()
    return 202, {}, view(_blank(C.course(cid)))


def _missed(c, iid, key, body):
    """A case he says it missed (plan-additions A4): a market and a moment of Study. The answer names the part that
    failed, what it found, by how much, and the change that lets the case in. The day is marked seen."""
    import datetime
    from zoneinfo import ZoneInfo

    import history_split
    import simulator_conditions as K

    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    cond = idea.get("condition") or {}
    if not cond.get("setup"):
        raise C.Problem(
            409,
            "condition-first",
            "Its condition first",
            "Read the card into a condition first.",
        )
    coin, t = body.get("coin"), body.get("at")
    mine = c.get("markets") or C.markets_all()
    errors = []
    if coin not in mine:
        errors.append({"pointer": "/coin", "detail": "a market of this simulation"})
    if not isinstance(t, int) or isinstance(t, bool):
        errors.append({"pointer": "/at", "detail": "a moment, in milliseconds"})
    elif history_split.part_of(t) != "study":
        errors.append(
            {
                "pointer": "/at",
                "detail": "a moment of Study: other days are kept from you",
            }
        )
    if errors:
        raise C.Problem(
            422, "invalid", "A value is not allowed", errors[0]["detail"], errors
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    parts = []
    for n, x in enumerate(cond["parts"]):
        parts += [n] * len((x.get("condition") or {}).get("steps") or [])
    answer = K.reader(
        {"do": "whyNot", "idea": cond["setup"], "coin": coin, "t": t, "parts": parts},
        timeout=120,
    )
    date = (
        datetime.datetime.fromtimestamp(t / 1000, datetime.timezone.utc)
        .astimezone(ZoneInfo("Europe/Berlin"))
        .date()
        .isoformat()
    )
    with C.LOG.hold(cid):
        C._write(
            cid,
            key,
            "idea.missed",
            {"idea": iid, "coin": coin, "t": t, "date": date, "answer": answer},
        )
    return 200, {}, view(_blank(C.course(cid)))


DRAWING = """READ HIS DRAWING
A trader drew on a chart of one market, at a moment he picked. Read what he drew with the engine's facts at that moment
(both below, as data: there is no picture) and write the idea as a card. Map each thing he drew to an engine fact: a line
at a price is a level the facts name (a session's high or low, a swing, a gap), a box is a zone the facts name, a fib
names a leg and a ratio. Never add a reason he did not draw. Where more than one reading fits (a swing leg or an internal
leg, a pivot length of 8 or 10, which session's level), give each reading with its own parts in "readings": he picks one.

THE FORMAT: the card's JSON as below, and "readings": [{"name": "...", "condition": [parts as in "condition"]}] when more
than one fits"""


def _moments(c, key, body):
    """POST /courses/<id>/ideas/moments {moments: [{coin, at}]}: moments he marks on charts of Study, "like this" (Update 1,
    Chapter 16 Part 1). The engine's facts at each as the form's checks, and the checks they share, which he ticks into
    an idea from the form. No AI. Each marked day is seen, as a shape search's days are: never served blind."""
    import datetime
    from zoneinfo import ZoneInfo

    import history_split
    import simulator_conditions as K

    ms, mine = body.get("moments"), c.get("markets") or C.markets_all()
    ok = (
        isinstance(ms, list)
        and 1 <= len(ms) <= 5
        and all(
            isinstance(m, dict)
            and m.get("coin") in mine
            and isinstance(m.get("at"), int)
            and not isinstance(m.get("at"), bool)
            and history_split.part_of(m["at"]) == "study"
            for m in ms
        )
    )
    if not ok:
        d = "1 to 5 moments, each a market of this simulation and a moment of Study in milliseconds"
        raise C.Problem(
            422,
            "invalid",
            "A value is not allowed",
            d,
            [{"pointer": "/moments", "detail": d}],
        )
    got = K.reader(
        {"do": "moments", "moments": [{"coin": m["coin"], "t": m["at"]} for m in ms]},
        timeout=180,
    )
    days = sorted(
        {
            datetime.datetime.fromtimestamp(m["at"] / 1000, datetime.timezone.utc)
            .astimezone(ZoneInfo("Europe/Berlin"))
            .date()
            .isoformat()
            for m in ms
        }
    )
    cid = c["id"]
    with C.LOG.hold(cid):
        if not C.LOG.key_used(cid, key):
            C._write(
                cid, key, "search.shown", {"dates": days}
            )  # the days he marked are seen
    return 200, {}, {"each": got["each"], "shared": got["shared"]}


def _from_drawing(c, key, body):
    """An idea from a drawing on a chart he picked (plan-additions A3): his drawings on that market in the three days up to
    the moment, and the engine's facts at that moment, read by Claude into a card. No sentence typed. The day is seen."""
    import datetime
    from zoneinfo import ZoneInfo

    import chart_drawings
    import history_split
    import simulator_conditions as K

    coin, t = body.get("coin"), body.get("at")
    mine = c.get("markets") or C.markets_all()
    errors = []
    if coin not in mine:
        errors.append({"pointer": "/coin", "detail": "a market of this simulation"})
    if not isinstance(t, int) or isinstance(t, bool):
        errors.append({"pointer": "/at", "detail": "a moment, in milliseconds"})
    elif history_split.part_of(t) != "study":
        errors.append(
            {
                "pointer": "/at",
                "detail": "a moment of Study: other days are kept from you",
            }
        )
    if errors:
        raise C.Problem(
            422, "invalid", "A value is not allowed", errors[0]["detail"], errors
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 201, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    # his drawings with a point in the three days up to his moment, each cut to its points up to the moment: what he drew
    # on to after it is never sent (the review of Chapter 3, M7)
    near = []
    for d in chart_drawings.load_drawings(coin):
        pts = [
            p for p in d.get("points") or [] if t - 3 * 86400000 <= p.get("t", 0) <= t
        ]
        if pts:
            near.append({"tool": d.get("tool"), "points": pts})
    if not near:
        raise C.Problem(
            409,
            "no-drawing",
            "Nothing drawn there",
            f"Draw the idea on {coin}'s chart near that moment first.",
        )
    chart = K.reader({"do": "chartAt", "coin": coin, "t": t}, timeout=120)
    when = datetime.datetime.fromtimestamp(t / 1000, datetime.timezone.utc).astimezone(
        ZoneInfo("Europe/Berlin")
    )
    window = next(
        (k for k, v in KZ.items() if v == chart["chart"].get("session")), "any"
    )
    prompt = "\n".join(
        [
            DRAWING,
            "",
            CARD,
            "",
            f"THE MARKET: {coin}",
            f"THE MOMENT: {when.strftime('%Y-%m-%d %H:%M')} Berlin",
            "HIS DRAWINGS: " + json.dumps(near),
            "THE FACTS AT THAT MOMENT: " + json.dumps(chart["chart"]),
            "",
            "ANSWER: the JSON of the card",
        ]
    )
    try:
        card = card_of(claude_runner.ask_claude(prompt))
    except HttpError as e:
        raise C.Problem(
            409
            if e.code in ("stopped", "claude-off")
            else 502,  # Claude switched off is said, never a failure (review 5, L3)
            e.code if e.code in ("stopped", "claude-off") else "claude-unavailable",
            "Claude did not answer",
            f"{e.message} Nothing was written.",
        ) from None
    if card is None:
        raise C.Problem(
            502,
            "card-unreadable",
            "The card could not be read",
            "Claude's answer was not a card. Nothing was written. Try again.",
        )
    hindsight_only(card)
    words = f"From your drawing on {coin}, {when.strftime('%a %d %b %Y, %H:%M')} Berlin"
    with C.LOG.hold(cid):
        now = _blank(C.course(cid))
        iid = f"i{len(now['ideas']) + 1}"
        C._write(
            cid,
            key,
            "idea.said",
            {
                "idea": iid,
                "window": window,
                "words": words,
                "drawing": {"coin": coin, "t": t},
                "date": when.date().isoformat(),
                # every day a point he sent stands on is seen, not only the moment's
                "dates": sorted(
                    {
                        datetime.datetime.fromtimestamp(
                            p["t"] / 1000, datetime.timezone.utc
                        )
                        .astimezone(ZoneInfo("Europe/Berlin"))
                        .date()
                        .isoformat()
                        for d in near
                        for p in d["points"]
                    }
                ),
            },
        )
        C._write(
            cid, f"{C.SERVER_KEY}card|{key}", "idea.carded", {"idea": iid, "card": card}
        )
        _write_card(cid, _blank(C.course(cid))["ideas"][iid], card)
    return 201, {}, view(_blank(C.course(cid)))


def _differ(c, iid, key):
    """Two readings of his words, and the cases they disagree on (UPDATE-1.md Chapter 16, stress test Two readings):
    each reading read into an idea the way a card is, then days of Study where one opens a window and the other opens
    none, a few each way. A reading with a part the engine cannot check is refused, named, never compared with something
    close. The days shown are seen."""
    import simulator_conditions as K
    import readable_days

    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    card = idea["cards"][-1] if idea["cards"] else {}
    rs = card.get("readings") or []
    if len(rs) < 2:
        raise C.Problem(
            409,
            "one-reading",
            "One reading",
            "Your words fit one reading: there is nothing to compare.",
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    bind = ALL_DAY if idea["window"] == "any" else [KZ[idea["window"]]]
    setups = []
    for n, r in enumerate(rs[:2]):
        lines, known = [], []
        for x in r["condition"]:
            text = (
                json.dumps(x["condition"])
                if x.get("condition")
                else K.ask(x["part"], x["words"], known)
            )
            cond, _, gap = K.proposal(x["part"], text, known)
            if gap or not cond:
                raise C.Problem(
                    409,
                    "reading-missing",
                    "A reading the engine cannot check",
                    f"Reading {n + 1}, {x['words']}: {gap or 'the system cannot check this yet.'}",
                )
            lines.append({"part": x["part"], "condition": cond})
            known += [
                k for st in cond.get("steps") or [] for k in (st.get("keep") or {})
            ]
        got = K.reader({"do": "idea", "windows": bind, "lines": lines})
        if not got["idea"]:
            raise C.Problem(
                409,
                "reading-missing",
                "A reading the engine cannot check",
                f"Reading {n + 1}: {'. '.join(got['problems'])}",
            )
        setups.append(got["idea"])
    sp = K.span(c)
    mine = set(c.get("markets") or sp)
    sp = {k: v for k, v in sp.items() if k in mine}
    if not sp:
        raise C.Problem(
            409,
            "no-history",
            "No history",
            "No market of this simulation has readable days.",
        )
    got = K.reader(
        {
            "do": "readingsDiffer",
            "ideas": setups,
            "markets": sorted(sp),
            "from": readable_days.midnight(min(a for a, _ in sp.values())),
            "to": readable_days.midnight(max(z for _, z in sp.values())),
            "excludeDates": sorted(C._seen_everywhere()),
            "seed": len(idea["cards"]),
        },
        timeout=300,
    )
    with C.LOG.hold(cid):
        C._write(
            cid,
            key,
            "idea.differed",
            {"idea": iid, "card": len(idea["cards"]), "cases": got["cases"]},
        )
        C._write(
            cid,
            f"{C.SERVER_KEY}differ|{key}",
            "search.shown",
            {"dates": sorted({x["date"] for x in got["cases"]})},
        )  # each day shown is seen
    return 200, {}, view(_blank(C.course(cid)))


def _needs_read_back(cond):
    """UPDATE-1.md Chapter 16, Part 1: a condition Claude wrote from his words runs nothing until he confirms its
    read-back. One from the form is his own lines. A reading from before this rule names no source and is not held."""
    return bool(cond) and cond.get("by") == "words" and not cond.get("read_back")


def _read_back(c, iid, key, body):
    """He read the condition back in plain sentences and says it is what he means: this reading may now run. He names
    the reading he saw, so a newer reading he has not seen is never confirmed by it."""
    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    cond = idea.get("condition")
    if not cond or not cond.get("setup"):
        raise C.Problem(
            409,
            "condition-first",
            "Its condition first",
            "Read the card into a condition first: there is nothing to read back yet.",
        )
    if (body or {}).get("reading") != cond.get("reading"):
        raise C.Problem(
            409,
            "read-back-stale",
            "A newer reading",
            "The condition was read again since you looked. Read the new one back first.",
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    with C.LOG.hold(cid):
        C._write(cid, key, "idea.read_back", {"idea": iid, "reading": cond["reading"]})
    return 200, {}, view(_blank(C.course(cid)))


def _examples(c, iid, key):
    """Its examples from Study: 3 clear cases, 3 near misses and 2 edge cases (PLAN.md Chapter 3 step 2), found by code
    from the simulation's markets, never a day seen in any simulation. Each near miss names the card part it fails."""
    import simulator_conditions as K

    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    cond = idea.get("condition")
    if not cond or not cond.get("setup") or cond["card"] != len(idea["cards"]):
        raise C.Problem(
            409,
            "condition-first",
            "Its condition first",
            "Read the card into a condition first: the examples are its windows.",
        )
    if _needs_read_back(cond):
        raise C.Problem(
            409,
            "read-back-first",
            "Its read-back first",
            "Read the condition back and confirm it is what you mean. Nothing runs before that.",
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    # each step of the idea, the card part it came from: a near miss names the part it fails
    parts = []
    for n, x in enumerate(cond["parts"]):
        parts += [n] * len((x.get("condition") or {}).get("steps") or [])
    sp = K.span(c)
    mine = set(c.get("markets") or sp)
    sp = {k: v for k, v in sp.items() if k in mine}
    if not sp:
        raise C.Problem(
            409,
            "no-history",
            "No history",
            "No market of this simulation has readable days.",
        )
    import readable_days

    got = K.reader(
        {
            "do": "ideaExamples",
            "idea": cond["setup"],
            "parts": parts,
            "markets": sorted(sp),
            "from": readable_days.midnight(min(a for a, _ in sp.values())),
            "to": readable_days.midnight(max(z for _, z in sp.values())),
            "excludeDates": sorted(C._seen_everywhere()),
            "seed": int(idea.get("examples_runs") or 0)
            + 1,  # a fresh set walks the months anew (L2)
        },
        timeout=300,
    )
    # shuffled with the set's own seed: the order never says which is which (M3)
    import random

    cases = got["clear"] + got["near"] + got["edge"]
    random.Random(int(idea.get("examples_runs") or 0) + 1).shuffle(cases)
    with C.LOG.hold(cid):
        C._write(
            cid,
            key,
            "idea.examples",
            {
                "idea": iid,
                "condition": cond["card"],
                "reading": cond.get("reading"),
                "cases": cases,
            },
        )
    return 200, {}, view(_blank(C.course(cid)))


def _import(c, key, body):
    """POST /courses/<id>/ideas/import {from, idea}: an idea of the Search page carried into this simulation (A9): its
    card, its condition and fingerprint, its examples, every example he judged as a fixture, and its confirmation. Nothing
    is done twice."""
    src_id, src_idea = body.get("from"), body.get("idea")
    src = C.course(src_id) if isinstance(src_id, str) else None
    idea = _blank(src)["ideas"].get(src_idea) if src else None
    if not idea or not idea.get("cards"):
        raise C.Problem(
            404, "not-found", "Not found", "There is no such idea to carry."
        )
    cond = idea.get("condition") or {}
    if not cond.get("setup"):
        raise C.Problem(
            409,
            "condition-first",
            "Its condition first",
            "Read the card into a condition first.",
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 201, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    j = idea.get("judged") or {}
    confirmed = (
        bool(j.get("confirmed"))
        and j.get("reading") == cond.get("reading")
        and cond.get("card") == len(idea["cards"])
    )
    with C.LOG.hold(cid):
        now = _blank(C.course(cid))
        iid = f"i{len(now['ideas']) + 1}"

        def say(k, t, d):  # one event of the carried idea, each under its own key
            C._write(cid, f"{key}|{k}" if k else key, t, {"idea": iid, **d})

        say(
            None,
            "idea.said",
            {
                "window": idea["window"],
                "words": idea["words"],
                "drawing": idea.get("drawing"),
            },
        )
        say(
            "card",
            "idea.carded",
            {"card": {k: v for k, v in idea["cards"][-1].items() if k != "at"}},
        )
        say(
            "cond",
            "idea.conditioned",
            {
                k: cond.get(k)
                for k in (
                    "parts",
                    "setup",
                    "problems",
                    "words",
                    "broken",
                    "fingerprint",
                    "by",
                    "read_back",
                )
            }
            | {"card": 1},
        )
        ex = idea.get("examples") or {}
        if ex.get("cases"):
            say(
                "ex",
                "idea.examples",
                {"condition": 1, "reading": 1, "cases": ex["cases"]},
            )
        if j.get("verdicts") is not None and j:
            say(
                "judged",
                "idea.judged",
                {
                    "condition": 1,
                    "reading": 1,
                    "verdicts": j.get("verdicts") or [],
                    "agreed": j.get("agreed", 0),
                    "of": j.get("of", 0),
                    "confirmed": confirmed,
                },
            )
        say(
            "fixtures",
            "idea.imported",
            {
                "from": {"course": src_id, "idea": src_idea},
                "fixtures": idea.get("fixtures") or [],
            },
        )
        _write_card(cid, _blank(C.course(cid))["ideas"][iid], idea["cards"][-1])
    return 201, {}, view(_blank(C.course(cid)))


def _reword(c, iid, key, body):
    """His words changed, after a disagreement (PLAN.md Chapter 3: a no changes the wording): a new card from them. The
    condition read before is then out of date, and so are its examples and its confirmation."""
    idea = c["ideas"].get(iid)
    if not idea:
        raise C.Problem(
            404, "not-found", "Not found", "This simulation has no idea with this id."
        )
    words = str(body.get("words") or "").strip()
    if not words or len(words) > 2000:
        raise C.Problem(
            422,
            "invalid",
            "A value is not allowed",
            "your words, 1 to 2000 characters",
            [{"pointer": "/words", "detail": "your words, 1 to 2000 characters"}],
        )
    cid = c["id"]
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, view(_blank(C.course(cid)))
    card = _ask(idea["window"], words)
    with C.LOG.hold(cid):
        C._write(cid, key, "idea.reworded", {"idea": iid, "words": words})
        C._write(
            cid, f"{C.SERVER_KEY}card|{key}", "idea.carded", {"idea": iid, "card": card}
        )
        _write_card(cid, _blank(C.course(cid))["ideas"][iid], card)
    return 200, {}, view(_blank(C.course(cid)))


def route(method, cid, rest, headers, read_body):
    """/ideas (GET, POST), /ideas/<id>/answers, /condition and /examples (POST)."""
    c = C.course(cid)
    if not c:
        read_body()
        raise C._not_found()
    _blank(c)
    if rest == ["ideas"] and method == "GET":
        read_body()
        return 200, {}, view(c)
    key = C._need_key(headers)
    body = C._body(read_body)
    if c["status"] != "locked":
        raise C._not_playing("takes a new idea")
    if rest == ["ideas"] and method == "POST":
        return _new(c, key, body)
    if rest == ["ideas", "import"] and method == "POST":
        return _import(c, key, body)
    if rest == ["ideas", "moments"] and method == "POST":
        return _moments(c, key, body)
    if rest == ["ideas", "form"] and method == "POST":
        return _form(c, key, body)
    if rest == ["ideas", "drawing"] and method == "POST":
        return _from_drawing(c, key, body)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "words"
        and method == "POST"
    ):
        return _reword(c, rest[1], key, body)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "answers"
        and method == "POST"
    ):
        return _answers(c, rest[1], key, body)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "condition"
        and method == "POST"
    ):
        return _condition(c, rest[1], key)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "differ"
        and method == "POST"
    ):
        return _differ(c, rest[1], key)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "readback"
        and method == "POST"
    ):
        return _read_back(c, rest[1], key, body)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "examples"
        and method == "POST"
    ):
        return _examples(c, rest[1], key)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "verdicts"
        and method == "POST"
    ):
        return _verdicts(c, rest[1], key, body)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "missed"
        and method == "POST"
    ):
        return _missed(c, rest[1], key, body)
    if (
        len(rest) == 3
        and rest[0] == "ideas"
        and rest[2] == "count"
        and method == "POST"
    ):
        return _count(c, rest[1], key)
    raise C.Problem(
        405,
        "method-not-allowed",
        "Not allowed",
        "This address does not take this request.",
    )
