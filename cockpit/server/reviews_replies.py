"""What Reviews' Claude answered, read back: each kind of answer parsed into what the store keeps (a reply of the talk, a
story, a verdict and its lesson, a script, a flag check), a story checked against the trade's outcome, and plain_text, the
cleaner every text the application shows goes through. Pure: no files, no HTTP, no Claude call. The words an answer may
carry are the prompts' own (reviews_claude.py)."""

import re

from reviews_claude import CAUSES, SAID


def parse_flag_check(text):
    """Claude's answer to a flag check: ("confirmed" or "still there", its reason), or None when it said neither."""
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        if low.startswith("gone:"):
            return "confirmed", line.split(":", 1)[1].strip()[:300]
        if low.startswith("holds:"):
            return "still there", line.split(":", 1)[1].strip()[:300]
    return None


R_SAID = re.compile(r"([-+]?\d+(?:\.\d+)?)\s?R\b")
HIT = r"(?:closes? |runs? |trades? |goes? |breaks? |pushes? )?(?:through|past|beyond|over|above|below|into|to|at|hits?|takes?|took|tags?|tagged|reach(?:es|ed)?|fills?|triggers?)"


def check_story(story, trade, line):
    """The lines of a story that contradict the trade's outcome, each with why: the stop hit on a trade that reached its
    target (or the other way round), the exit at another minute than the one the candles gave, a loss deeper than the worst
    point. 2026-10-07: Claude told "through the stop, -1R" at 10:10 on a trade whose worst point was -0.7R and whose target
    was hit at 11:16; the 10:10 candle's high was 122.04 against a stop at 122.26."""
    res = (trade.get("result") or {}).get("exit")
    rows = [m for m in (line or []) if m.get("kind") == "trade"]
    exit_at = next((m["t"] for m in rows if m.get("part") == "exit"), None)
    exit_clock = next((m["clock"] for m in rows if m.get("part") == "exit"), None)
    worst = None
    for m in rows:
        w = re.search(r"Worst point: ([-+]?\d+(?:\.\d+)?)R", m.get("text") or "")
        if w:
            worst = float(w.group(1))
    if res == "stop" and (trade.get("result") or {}).get("R") is not None:
        worst = min(worst if worst is not None else 0, float(trade["result"]["R"]))
    wrong = []
    for x in story or []:
        low = x["text"].lower()
        rs = [float(v) for v in R_SAID.findall(x["text"])]
        stop_hit = "stop" in low and (
            any(v <= -0.95 for v in rs)
            or re.search(HIT + r" (?:the |your |its |his |her )?stop\b", low)
            or re.search(
                r"stop(?:ped)? (?:is |was |gets |got )?(?:hit|taken|triggered|out)", low
            )
        )
        target_hit = "target" in low and (
            re.search(HIT + r" (?:the |your |its |his |her )?target\b", low)
            or re.search(
                r"target (?:is |was |gets |got )?(?:hit|reached|filled|taken)", low
            )
            or any(v >= 0.95 for v in rs)
        )
        if res == "target" and stop_hit:
            wrong.append((x, "the stop was never touched"))
        elif res == "stop" and target_hit:
            wrong.append((x, "the target was never reached"))
        elif (
            exit_at is not None
            and ((res == "target" and target_hit) or (res == "stop" and stop_hit))
            and abs(int(x["t"]) - int(exit_at)) > 10 * 60 * 1000
        ):
            wrong.append((x, f"the {res} was hit at {exit_clock}"))
        elif worst is not None and any(v < worst - 0.05 for v in rs if v < 0):
            wrong.append((x, f"the worst point was {worst:g}R"))
    return wrong


def parse_system(text, entry_ms):
    """The SYSTEM lines of Claude's new review: what the system's reading missed, each at its minute. A line whose time
    cannot be read is dropped."""
    import reviews_clock

    out = []
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        if not line.lower().startswith("system:"):
            continue
        parts = [x.strip() for x in line.split(":", 1)[1].split("|", 1)]
        t = reviews_clock.moment_of(parts[0], entry_ms) if len(parts) == 2 else None
        if t is not None and parts[1]:
            out.append(
                {
                    "t": t,
                    "clock": reviews_clock.berlin(t, day=False),
                    "text": parts[1][:300],
                }
            )
    return out[:8]


def parse_redo(text, entry_ms):
    """Claude's whole new review told apart."""
    sc = parse_script(text, entry_ms)
    return {
        "story": parse_story(text, entry_ms),
        "verdict": parse_verdict(text),
        "script": {k: sc[k] for k in ("steps", "valid", "invalid")},
        "system": parse_system(text, entry_ms),
    }


def parse_story(text, entry_ms):
    """Claude's story told apart: [{t, clock, text}], each line at its moment (Berlin time near the entry). A line whose time
    cannot be read is dropped."""
    import reviews_clock

    out = []
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        if not line.lower().startswith("story:"):
            continue
        parts = [x.strip() for x in line.split(":", 1)[1].split("|", 1)]
        t = reviews_clock.moment_of(parts[0], entry_ms) if len(parts) == 2 else None
        if t is not None and parts[1]:
            out.append(
                {
                    "t": t,
                    "clock": reviews_clock.berlin(
                        t,
                        day=reviews_clock.berlin(t)[:-6]
                        != reviews_clock.berlin(entry_ms)[:-6],
                    ),
                    "text": parts[1][:300],
                }
            )
    return sorted(out, key=lambda x: x["t"])[:10]


def parse_lesson(text):
    """A system trade's lesson told apart: {cause, evidence, entry, stop, target, why, confidence, unsure}. None without
    a known cause. A price written as same stays None (the system's own)."""
    out = {}
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        body = line.split(":", 1)[1].strip(" *") if ":" in line else ""
        parts = [x.strip() for x in body.split("|")]
        if low.startswith("cause:") and "cause" not in out:
            word = parts[0].lower().strip(" .")
            if word in CAUSES:
                out["cause"], out["evidence"] = (
                    word,
                    plain_text(parts[1] if len(parts) > 1 else "")[:300],
                )
        elif low.startswith("lesson:") and "why" not in out and len(parts) >= 3:
            for k, v in zip(("entry", "stop", "target"), parts[:3]):
                out[k] = (
                    None if v.lower().strip(" .") in ("same", "none", "") else _price(v)
                )
            out["why"] = plain_text(parts[3] if len(parts) > 3 else "")[:300]
        elif low.startswith("confidence:") and "confidence" not in out:
            word = parts[0].lower().strip(" .")
            if word in ("low", "medium", "high"):
                out["confidence"], out["unsure"] = (
                    word,
                    plain_text(parts[1] if len(parts) > 1 else "")[:300],
                )
    if "cause" not in out:
        return None
    if out["cause"] in (
        "variance",
        "invalid",
    ):  # nothing to move: the rule held, or the setup should not exist
        out.update(entry=None, stop=None, target=None)
    out.setdefault("why", "")
    out.setdefault("confidence", "low")
    out.setdefault("unsure", "")
    for k in ("entry", "stop", "target"):
        out.setdefault(k, None)
    return out


def parse_verdict(text):
    """Claude's proposal told apart: what was right, what to do better, the grade and its reason. A wrong line is dropped."""
    right, better, grade, why, names = [], [], None, "", []
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        body = line.split(":", 1)[1].strip(" .*") if ":" in line else ""
        if low.startswith("right:") and body and body not in right:
            right.append(body[:80])
        elif low.startswith("better:") and body and body not in better:
            better.append(body[:80])
        elif low.startswith("name:") and body and body not in names:
            names.append(body[:60])
        elif low.startswith("grade:") and grade is None:
            parts = [x.strip() for x in body.split("|", 1)]
            if parts[0] in ("A+", "A", "Skip"):
                grade, why = parts[0], (parts[1] if len(parts) > 1 else "")[:300]
    return {
        "right": right[:6],
        "better": [x for x in better if x not in right][:4],
        "grade": grade,
        "why": why,
        "names": names[:3],
        "lesson": parse_lesson(text),
    }


def parse_script(text, entry_ms):
    """Claude's draft told apart: the steps (must or nice, the moment on this trade, what each rests on), when the setup still
    counts, when not, and its question. A line written wrongly is dropped."""
    import reviews_clock

    steps, valid, invalid, ask = [], [], [], ""
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        body = line.split(":", 1)[1].strip() if ":" in line else ""
        if low.startswith("step:"):
            parts = [x.strip() for x in body.split("|")] + ["", "", ""]
            if parts[0].lower() in ("must", "nice") and parts[1]:
                steps.append(
                    {
                        "text": parts[1][:400],
                        "must": parts[0].lower() == "must",
                        "time": reviews_clock.moment_of(parts[2], entry_ms),
                        "on": parts[3][:40],
                    }
                )
        elif low.startswith("valid:") and body:
            valid.append(body[:400])
        elif low.startswith("invalid:") and body:
            invalid.append(body[:400])
        elif low.startswith("ask:") and body:
            ask = body[:300]
    return {"steps": steps[:10], "valid": valid[:6], "invalid": invalid[:6], "ask": ask}


def _price(x):
    try:
        v = float(str(x).replace(",", "").strip())
        return v if v > 0 and v == v and v != float("inf") else None
    except ValueError:
        return None


def plain_text(text):
    """No dash used as punctuation and no semicolon in anything the application shows (the trader, 2026-10-11: "never
    have dashes or ; in any of the application text ever"): a dash becomes a comma, a semicolon a full stop and a capital. A
    minus sign in a number and a hyphen inside a word stay; a list marker at a line's start stays. The lines that use ";" as a
    separator (REPLY:, Quick answers:) keep it there, it is never shown."""
    out = []
    for line in (text or "").split("\n"):
        m = re.match(r"^(\s*)([-*•]\s+|\d+[.)]\s+)", line)
        pre, x = (m.group(0), line[m.end() :]) if m else ("", line)
        keep_semis = x.lstrip().lower().startswith(("reply:", "quick answers:"))
        x = re.sub(r"\s*[‒–—―]+\s*", ", ", x)
        x = re.sub(r"(\S)\s+-{1,2}\s+(?=\S)", r"\1, ", x)
        if not keep_semis:
            x = re.sub(r"\s*;\s*(\S?)", lambda g: ". " + g.group(1).upper(), x)
        x = re.sub(r",\s*([,.!?:])", r"\1", x)
        x = re.sub(r"^\s*,\s*", "", x).rstrip()
        out.append(pre + x)
    return "\n".join(out)


def parse_reply(text, entry_ms):
    """Claude's answer told apart: its words for the trader, the short labels, what it offers to do (each a thing the trader
    can click) and the check of the setup's rules. A line Claude wrote wrongly is dropped, never shown."""
    import reviews_clock

    words, actions, checks, quick, replies = [], [], [], [], []
    settled, still, done = [], [], ""
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        if low.startswith("quick answers:"):
            quick = [
                x.strip(" .*")
                for x in line.split(":", 1)[1].split(";")
                if x.strip(" .*")
            ][:6]
        elif low.startswith("reply:"):
            replies = [
                x.strip(" .*")
                for x in line.split(":", 1)[1].split(";")
                if x.strip(" .*")
            ][:4]
        elif low.startswith("settled:"):
            parts = [x.strip() for x in line.split(":", 1)[1].split("|", 1)]
            if len(parts) == 2 and parts[0].lower() in SAID and parts[1]:
                settled.append({"kind": parts[0].lower(), "text": parts[1][:400]})
        elif low.startswith("open:"):
            if line.split(":", 1)[1].strip(" .*"):
                still.append(line.split(":", 1)[1].strip(" .*")[:120])
        elif low.startswith("done:"):
            done = line.split(":", 1)[1].strip()[:300]
        elif low.startswith("system:"):
            pass  # read whole below (parse_system), kept off the words
        elif low.startswith("check:"):
            parts = [x.strip() for x in line.split(":", 1)[1].split("|")]
            if (
                len(parts) >= 2
                and parts[0].lower() in ("yes", "no", "unsure")
                and parts[1]
            ):
                check = {"ok": parts[0].lower(), "rule": parts[1][:200]}
                at = (
                    reviews_clock.moment_of(parts[2], entry_ms)
                    if len(parts) > 2
                    else None
                )
                if at is not None:
                    check["time"] = at  # where that step happened on this trade
                checks.append(check)
        elif low.startswith("do:"):
            parts = [x.strip() for x in line.split(":", 1)[1].split("|")]
            kind, a = parts[0].lower(), parts[1:] + ["", "", "", "", ""]
            if kind == "show":
                price, at = _price(a[1]), reviews_clock.moment_of(a[2], entry_ms)
                if a[0] and (price is not None or at is not None):
                    actions.append(
                        {"do": "show", "label": a[0][:80], "price": price, "time": at}
                    )
            elif kind == "order":  # when the order was set, the trader's click sets it
                at = reviews_clock.moment_of(a[0], entry_ms)
                if at is not None:
                    actions.append(
                        {"do": "order", "label": (a[1] or a[0])[:80], "time": at}
                    )
            elif kind == "goto":
                at = reviews_clock.moment_of(a[0], entry_ms)
                if at is not None:
                    actions.append(
                        {"do": "goto", "label": (a[1] or a[0])[:80], "time": at}
                    )
            elif kind == "try":
                stop = _price(a[0])
                if stop is not None:
                    actions.append(
                        {
                            "do": "try",
                            "label": (a[2] or "another stop")[:80],
                            "stop": stop,
                            "target": _price(a[1]),
                        }
                    )
            elif kind == "box":
                top, bottom, t1 = (
                    _price(a[1]),
                    _price(a[2]),
                    reviews_clock.moment_of(a[3], entry_ms),
                )
                if a[0] and top is not None and bottom is not None and t1 is not None:
                    actions.append(
                        {
                            "do": "box",
                            "label": a[0][:80],
                            "top": max(top, bottom),
                            "bottom": min(top, bottom),
                            "time": t1,
                            "until": reviews_clock.moment_of(
                                a[4] if len(a) > 4 else "", entry_ms
                            ),
                        }
                    )
            elif kind in ("leg", "fib"):
                t1, p1 = reviews_clock.moment_of(a[1], entry_ms), _price(a[2])
                t2, p2 = (
                    reviews_clock.moment_of(a[3] if len(a) > 3 else "", entry_ms),
                    _price(a[4] if len(a) > 4 else ""),
                )
                if a[0] and None not in (t1, p1, t2, p2):
                    actions.append(
                        {
                            "do": kind,
                            "label": a[0][:80],
                            "time": t1,
                            "price": p1,
                            "until": t2,
                            "price2": p2,
                        }
                    )
            elif (
                kind in ("why", "name", "remember", "rule", "nice", "valid", "invalid")
                and a[0]
            ):
                actions.append({"do": kind, "text": a[0][:400]})
        else:
            words.append(raw.rstrip())
    return {
        "text": "\n".join(words).strip(),
        "quick": quick,
        "replies": [x[:200] for x in replies],
        "actions": actions[:8],
        "checks": checks[:30],
        # Claude's running list of what the review settled, what it still calls open, and its word that it is done
        "settled": settled[:30],
        "open": still[:8],
        "done": done,
        # what the system's own reading missed, as Claude saw it in this answer
        "system": parse_system(text, entry_ms),
    }
