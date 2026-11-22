"""The review, the book on the path (docs/simulator-levels-proposal.md, On the path): Claude's recap of what it learned of
his reading, item by item, for him to correct.

A review is due once REVIEW_EVERY drawings or more were answered since the last review (a count of answers, never of
days). Claude is given only what he confirmed: the line of each drawing he answered and his own words, never a candle. Its
answer is read back as one block per item (ITEM, SAYS, ASKS), loosely: an item the map does not know is dropped. His
correction of an item is kept as his words for it, shown on the map and given to Claude in every later talk and review."""

import hashlib
import re

import simulator_knowledge as K
from reviews_replies import plain_text

REVIEW_EVERY = 5  # drawings answered since the last review that make the next one due
WORDS_MAX = 500  # his correction, in characters
TEXT_MAX = 1000  # what Claude says or asks of one item, in characters


def review_id(key):
    """A review's id from the key of the request that asked for it: the same key, the same review."""
    return "rv_" + hashlib.sha256(key.encode("utf-8")).hexdigest()[:10]


def answers(c):
    """Every answer of the course, in the order written."""
    out = [
        a
        for r in (c.get("rounds") or {}).values()
        for a in (r.get("answers") or {}).values()
    ]
    return sorted(out, key=lambda a: a["n"])


def status(c):
    """{due, answered_since, every, last}: whether the next review is due."""
    reviews = c.get("reviews") or []
    last = reviews[-1] if reviews else None
    since = sum(1 for a in answers(c) if a["n"] > (last["n"] if last else 0))
    return {
        "due": since >= REVIEW_EVERY,
        "answered_since": since,
        "every": REVIEW_EVERY,
        "last": {"id": last["id"], "written_at": last["written_at"]} if last else None,
    }


def evidence(c):
    """[(item, name, [lines])]: each item with answered observations, in the map's order, with the line of each drawing he
    confirmed of it and his own words."""
    obs = K.observations(c)
    names, order = K.names_and_order(c, obs)
    used = {o["item"] for o in obs}
    lines = {}
    for a in answers(c):
        if a["answer"] == "yes" and a["item"] == "position":
            items = sorted({v for v in (a.get("parts") or {}).values() if v})
        else:
            items = [a["item"]]
        line = a.get("said") or ""
        if a["answer"] == "other":
            line = f"{line} He called it: {a.get('words')}."
        for it in items:
            lines.setdefault(it, []).append(line.strip())
    return [
        (it, K.name_of(it, names=names), lines.get(it, []))
        for it in order
        if it in used
    ]


_LABEL = re.compile(r"^[\s>*#_`\d.)(\[\]-]*(item|says|asks)[\s*_`]*[:=-]\s*(.*)$", re.I)


def _plain_key(text):
    return " ".join(re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).split())


def _match(value, known):
    """The map's item a value names, by its key or its name, or None."""
    value = value.strip(" *_`\"'.")
    tries = [value, value.split("(")[0]] + re.findall(r"\(([^)]*)\)", value)
    for t in tries:
        k = _plain_key(t)
        if not k:
            continue
        for item, name in known.items():
            if k in (_plain_key(item), _plain_key(name)):
                return item
    return None


def parse(text, known):
    """[{item, says, asks}] from Claude's answer: one block per item, each started by an ITEM line, the SAYS and ASKS lines
    after it (a line with no label goes on with the one before). A block of an item not in `known` ({item: name}), with
    nothing said, or of an item met before is dropped."""
    blocks, cur, field = [], None, None
    for raw in (text or "").splitlines():
        m = _LABEL.match(raw)
        if m:
            label, value = m.group(1).lower(), m.group(2)
            if label == "item":
                cur = {"item": value, "says": [], "asks": []}
                blocks.append(cur)
                field = None
            elif cur is not None:
                field = label
                cur[field].append(value)
        elif cur is not None and field and raw.strip():
            cur[field].append(raw)
    out, seen = [], set()
    for b in blocks:
        item = _match(b["item"], known)
        says = plain_text(" ".join(" ".join(b["says"]).split()).strip(" *_`"))[
            :TEXT_MAX
        ]
        asks = plain_text(" ".join(" ".join(b["asks"]).split()).strip(" *_`"))[
            :TEXT_MAX
        ]
        if not item or item in seen or not says:
            continue
        seen.add(item)
        out.append({"item": item, "says": says, "asks": asks})
    return out


def public(c, rv):
    """A review as an answer: its items with their names and his correction of each, or None."""
    names, _ = K.names_and_order(c, K.observations(c))
    fixes = rv.get("corrections") or {}
    return {
        "id": rv["id"],
        "written_at": rv["written_at"],
        "items": [
            {
                "item": x["item"],
                "name": K.name_of(x["item"], names=names),
                "says": x["says"],
                "asks": x["asks"],
                "correction": {
                    "words": fixes[x["item"]]["words"],
                    "written_at": fixes[x["item"]]["written_at"],
                }
                if x["item"] in fixes
                else None,
            }
            for x in rv["items"]
        ],
    }
