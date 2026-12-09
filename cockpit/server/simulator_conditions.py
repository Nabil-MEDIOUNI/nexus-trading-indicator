"""From a line to a condition, and locking a learning (docs/simulator-design.md, From a line to a condition, Locking a
learning. the old plan (git 118643b9^), phase 6).

A line he kept gets one condition, proposed by Claude over the facts the engine gives (tools/fact-catalogue.js), checked
and said back in plain words by the reader itself (tools/condition-cli.js), never by Claude. He keeps it or corrects it in
his words, and Claude proposes again. A line the facts cannot express is said, never approximated: it is a gap. A family's
line holds one open value that each of its setups fills.

A setup is its lines' conditions put together. Before its count is first shown he writes his bar for it. The count is
where it would have appeared on the history, a rate a year and a market, with no outcome read. A lock is a fingerprint of
everything that decides what the setup finds. A try is one fingerprint that produced a number, and a count of a setup as
it stands unlocked is exploring: marked, counted, moving nothing.

The events are folded by `fold`, the page's part of the view is `view`, the routes `route` (the simulation's own:
/lines/<id>/condition..., /setups/<id>/bar, /count, /lock, /fill, /families/<id>/condition...)."""

import hashlib
import json
import os
import re
import subprocess
import threading

import claude_runner
import markets
import node_path
import readable_days
import simulator_courses as C
import simulator_how as H
import simulator_rounds as S
from http_utils import HttpError

HERE = os.path.dirname(os.path.abspath(__file__))
CLI = os.path.join(HERE, "..", "tools", "condition-cli.js")
PLAYER = 1  # the player of a position (position_result.play_strict) as the lock names it: a change of what it plays is a new number
EVENTS = (
    "condition.proposed",  # Claude's condition for a line, or the gap it found, checked and said back by the reader
    "condition.kept",
    "condition.corrected",  # his words on what is wrong with it: Claude proposes again
    "family.condition.proposed",
    "family.condition.kept",
    "setup.filled",  # the value a setup gives its family's open one
    "bar.set",  # his bar for a setup's count, written before the count is first shown
    "count.asked",  # his request for a count, written when it starts
    "count.run",  # a count's result: a try
    "setup.locked",
)
WINDOW_OF = {
    "asia": "Asia",
    "london": "London",
    "after_london": "Out1",
    "ny_am": "NYAM",
    "ny_midday": "Out2",
    "ny_pm": "NYPM",
    "after_ny_pm": "Out3",
}
DAY = 86400000

# ---------------------------------------------------------------- the reader, as the server calls it


def reader(q, timeout=60):
    """One answer of tools/condition-cli.js. Raises Problem when it fails."""
    try:
        p = subprocess.run(
            [node_path.node(), "--no-warnings", CLI],
            input=json.dumps(q),
            capture_output=True,
            text=True,
            timeout=timeout,
        )
    except (OSError, subprocess.TimeoutExpired) as e:
        raise C.Problem(
            502,
            "reader-failed",
            "The reader did not answer",
            f"{e}. Nothing was written.",
        ) from None
    try:
        got = json.loads(p.stdout or "{}")
    except ValueError:
        got = {"error": (p.stderr or p.stdout)[-300:]}
    if p.returncode != 0 or "error" in got:
        raise C.Problem(
            502,
            "reader-failed",
            "The reader did not answer",
            f"{got.get('error', '')} Nothing was written.",
        )
    return got


# ---------------------------------------------------------------- the fold


def _blank(c):
    H._blank(c)
    for k in ("bars", "counts", "locks"):
        c.setdefault(k, {})
    return c


def fold(c, e):
    _blank(c)
    t, d = e["type"], e["data"]
    if c["status"] != "locked":
        return c
    if t == "condition.proposed":
        x = c["lines"].get(d.get("line"))
        if not x or not isinstance(d.get("words"), str):
            return c
        cur = x.get("condition")
        if cur:
            x.setdefault("condition_earlier", []).append({**cur, "until": e["berlin"]})
        x["condition"] = {
            "status": "proposed",
            "condition": d.get("condition"),
            "words": d["words"],
            "gap": d.get("gap"),
            "asked": d.get("asked"),
            "by": d.get("by")
            or "claude",  # "hand": written part by part by him, no Claude asked (plan-additions A5)
            "at": e["berlin"],
            "n": e["n"],
        }
    elif t == "condition.kept":
        x = c["lines"].get(d.get("line"))
        if x and x.get("condition") and x["condition"]["status"] == "proposed":
            x["condition"]["status"], x["condition"]["n"] = "kept", e["n"]
    elif t == "family.condition.proposed":
        f = c["families"].get(d.get("family"))
        if not f or not isinstance(d.get("words"), str):
            return c
        if f.get("condition"):
            f.setdefault("condition_earlier", []).append(
                {**f["condition"], "until": e["berlin"]}
            )
        f["condition"] = {
            "status": "proposed",
            "condition": d.get("condition"),
            "words": d["words"],
            "gap": d.get("gap"),
            "at": e["berlin"],
            "n": e["n"],
        }
    elif t == "family.condition.kept":
        f = c["families"].get(d.get("family"))
        if f and f.get("condition") and f["condition"]["status"] == "proposed":
            f["condition"]["status"], f["condition"]["n"] = "kept", e["n"]
    elif t == "setup.filled":
        s = c["setups"].get(d.get("setup"))
        v = d.get("value")
        if s and s["status"] == "named" and isinstance(v, str) and v in FILLS:
            s["fill"] = v
    elif t == "bar.set":
        s = c["setups"].get(d.get("setup"))
        lo, hi = d.get("low"), d.get("high")
        if (
            not s
            or not all(isinstance(v, (int, float)) and v >= 0 for v in (lo, hi))
            or lo > hi
        ):
            return c
        c["bars"].setdefault(s["id"], []).append(
            {"low": lo, "high": hi, "at": e["berlin"], "n": e["n"]}
        )
    elif t == "count.run":
        if d.get("setup") not in c["setups"] or not isinstance(
            d.get("fingerprint"), str
        ):
            return c
        c["counts"].setdefault(d["setup"], []).append(
            {**d, "at": e["berlin"], "n": e["n"]}
        )
    elif t == "setup.locked":
        s = c["setups"].get(d.get("setup"))
        if not s or not isinstance(d.get("fingerprint"), str):
            return c
        mine = c["locks"].setdefault(s["id"], [])
        if not any(
            x["fingerprint"] == d["fingerprint"] for x in mine
        ):  # the same fingerprint locked again is nothing new
            mine.append({**d, "version": len(mine) + 1, "at": e["berlin"], "n": e["n"]})
    return c


# ---------------------------------------------------------------- a setup as it stands


def bind_of(c):
    cfg = c["config"]
    return {
        "windows": [
            WINDOW_OF[w] for w in cfg["windows"]["checkpoints"] if w in WINDOW_OF
        ],
        "weekdays": [1, 2, 3, 4, 5, 6, 7]
        if cfg["days"]["weekends"]
        else [1, 2, 3, 4, 5],
    }


# the values a family's open one can take: a timeframe, a window, a side of a level or of a trade (tools/fact-catalogue.js)
FILLS = (
    "5m",
    "15m",
    "1h",
    "4h",
    "1d",
    "Asia",
    "London",
    "Out1",
    "NYAM",
    "Out2",
    "NYPM",
    "Out3",
    "high",
    "low",
    "long",
    "short",
)


def _fill(cond, value):
    """A family's condition with its open value filled: every "{open}" in its strings becomes the setup's value. The
    structure is walked, never its JSON text, so no value can break it."""
    if isinstance(cond, dict):
        return {k: _fill(v, value) for k, v in cond.items()}
    if isinstance(cond, list):
        return [_fill(v, value) for v in cond]
    if isinstance(cond, str):
        return cond.replace("{open}", value)
    return cond


def setup_of(c, sid, view=None):
    """The setup as its kept conditions say it: { setup, lines: [{id, part, words, condition status, gap}], gaps, ready,
    missing }. ready: every line's condition kept (a gap counts as kept) and the setup has an entry, a stop and a target."""
    v = view or H.view(c)
    s = next((x for x in v["setups"] if x["id"] == sid), None)
    own = c["setups"][sid]
    lines, parts = [], []
    fam = c["families"].get(own.get("family") or "")
    if fam and fam["status"] == "named":
        fc = fam.get("condition") or {}
        lines.append(
            {
                "id": fam["id"],
                "part": "context",
                "family": True,
                # the family's condition waits for this setup's own value before it is this setup's
                "status": fc.get("status")
                if own.get("fill") or fc.get("gap")
                else "proposed",
                "gap": fc.get("gap"),
            }
        )
        if fc.get("status") == "kept" and fc.get("condition") and own.get("fill"):
            parts.append(
                {"part": "context", "condition": _fill(fc["condition"], own["fill"])}
            )
    for ln in s["lines"] if s else []:
        x = c["lines"][ln["id"]]
        cond = x.get("condition") or {}
        lines.append(
            {
                "id": x["id"],
                "part": x["part"],
                "status": cond.get("status"),
                "gap": cond.get("gap"),
            }
        )
        if cond.get("status") == "kept" and cond.get("condition"):
            parts.append({"part": x["part"], "condition": cond["condition"]})
    side = s["side"] if s and s["side"] in ("long", "short") else "long"
    setup = {"side": side, "bind": bind_of(c), "steps": [], "cancel": []}
    for part in ("context", "point of interest"):
        for p in parts:
            if p["part"] == part:
                setup["steps"] += p["condition"].get("steps") or []
    for k in ("entry", "stop", "target"):
        p = next((p for p in parts if p["part"] == k), None)
        if p:
            setup[k] = p["condition"]["level"]
    for p in parts:
        if p["part"] == "invalidation":
            setup["cancel"] += p["condition"].get("checks") or []
    missing = [k for k in ("entry", "stop", "target") if k not in setup]
    if not setup["steps"]:
        missing.insert(0, "context")
    waiting = [
        ln for ln in lines if ln["status"] != "kept" and not ln["gap"]
    ]  # a gap is said, counted, and never waits
    return {
        "setup": setup,
        "lines": lines,
        "gaps": len([ln for ln in lines if ln["gap"]]),
        "missing": missing,
        "waiting": len(waiting),
        "ready": not waiting and not missing,
    }


def _fp_now(c, st):
    """The fingerprint of the setup as it stands, or None when the reader refuses it."""
    try:
        return fingerprint(c, st["setup"])
    except C.Problem:
        return None


def fingerprint(c, setup):
    """A hash of everything that decides which trades the setup finds: its whole conditions, the hours, the weekdays, the
    windows and the markets of the simulation, the versions of the reader, of the facts and of the player."""
    v = versions()
    body = {
        "setup": setup,
        "markets": sorted(markets.COINS),
        "versions": {"reader": v["reader"], "facts": v["facts"], "player": PLAYER},
    }
    return hashlib.sha256(
        json.dumps(body, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()[:16]


_VERSIONS = {}


def versions():
    if not _VERSIONS:
        _VERSIONS.update(reader({"do": "versions"}))
    return dict(_VERSIONS)


# ---------------------------------------------------------------- the count, a background job a setup
_jobs = {}  # (course, setup) -> { "state": "running" | "failed", "done": n, "of": n, "detail" }
_jobs_lock = threading.Lock()


def span(c):
    """The count's markets and days: each market with readable days, from its first one to the start of the exam's months."""
    cfg = c["config"]
    before = S.sealed_from(S.TODAY(), cfg["days"]["sealed_months"])
    pool = readable_days.pool(
        S.INDEX(),
        sorted(markets.COINS),
        pct=cfg["days"]["readable_pct"],
        before=before,
        weekends=True,
    )
    return {coin: (dates[0], before) for coin, dates in pool.items() if dates}


def _count(cid, sid, fp, setup, sp, key_of, part="study"):
    key = (cid, sid)
    total, result = {"formings": 0, "days": 0}, {}
    try:
        for i, (coin, (a, z)) in enumerate(sorted(sp.items())):
            frm, to = readable_days.midnight(a), readable_days.midnight(z)
            got = reader(
                {
                    "do": "count",
                    "setup": setup,
                    "markets": [coin],
                    "from": frm,
                    "to": to,
                    "part": part,
                },
                timeout=3600,
            )
            m = got["markets"][coin]
            result[coin] = m
            total["formings"] += m["formings"]
            total["days"] += m["days"]
            with _jobs_lock:
                _jobs[key]["done"] = i + 1
        rate = round(total["formings"] / total["days"] * 365, 2) if total["days"] else 0
        with C.LOG.hold(cid):
            c = _blank(C.course(cid))
            if c["status"] != "locked":  # archived while it counted: kept as it was
                with _jobs_lock:
                    _jobs.pop(key, None)
                return
            # exploring unless the setup as counted is locked by now (a lock made while it counted counts)
            exploring = not any(
                x["fingerprint"] == fp for x in c["locks"].get(sid) or []
            )
            C._write(
                cid,
                f"{C.SERVER_KEY}count|{key_of}",
                "count.run",
                {
                    "setup": sid,
                    "fingerprint": fp,
                    "exploring": exploring,
                    "markets": result,
                    "rate": rate,
                    "formings": total["formings"],
                    "days": total["days"],
                    "span": {k: list(v) for k, v in sp.items()},
                    "part": part,
                    "versions": {**versions(), "player": PLAYER},
                },
            )
        with _jobs_lock:
            _jobs.pop(key, None)
    except Exception as e:  # noqa: BLE001 - the job says it failed, the page offers it again
        with _jobs_lock:
            _jobs[key] = {
                "state": "failed",
                "detail": str(getattr(e, "detail", e))[:300],
            }


# ---------------------------------------------------------------- what the page is given


def view(c, v):
    """The conditions' part of How you trade, added to simulator_how's view v."""
    _blank(c)
    for ln in v["lines"]:
        x = c["lines"][ln["id"]]
        cond = x.get("condition")
        ln["condition"] = (
            {
                "status": cond["status"],
                "words": cond["words"],
                "gap": cond["gap"],
                "asked": cond.get("asked"),
                "at": cond["at"],
                # its parts, so the page can edit them one by one with AI off, and who wrote it (plan-additions A5)
                "condition": cond.get("condition"),
                "by": cond.get("by") or "claude",
                "earlier": [
                    {"words": y["words"], "gap": y["gap"], "until": y["until"]}
                    for y in x.get("condition_earlier") or []
                ],
            }
            if cond
            else None
        )
    for f in v["families"]:
        fc = c["families"][f["id"]].get("condition")
        f["condition"] = (
            {"status": fc["status"], "words": fc["words"], "gap": fc["gap"]}
            if fc
            else None
        )
    for s in v["setups"]:
        if s["status"] != "named":
            continue
        own = c["setups"][s["id"]]
        st = setup_of(c, s["id"], v)
        counts = c["counts"].get(s["id"]) or []
        locks = c["locks"].get(s["id"]) or []
        bars = c["bars"].get(s["id"]) or []
        tries = len({x["fingerprint"] for x in counts})
        with _jobs_lock:
            job = dict(_jobs.get((c["id"], s["id"])) or {})
        last = counts[-1] if counts else None
        s["check"] = {
            "lines": st["lines"],
            "gaps": st["gaps"],
            "waiting": st["waiting"],
            "missing": st["missing"],
            "ready": st["ready"],
            "fill": own.get("fill"),
            "bar": bars[-1] if bars else None,
            "bars_earlier": bars[:-1],
            "count": (
                {
                    "rate": last["rate"],
                    "formings": last["formings"],
                    "days": last["days"],
                    "markets": len(last["markets"]),
                    "exploring": last["exploring"],
                    "fingerprint": last["fingerprint"],
                    "at": last["at"],
                    "version": next(
                        (
                            x["version"]
                            for x in locks
                            if x["fingerprint"] == last["fingerprint"]
                        ),
                        None,
                    ),
                }
                if last
                else None
            ),
            "tries": tries,
            # the setup as it stands is locked already: a lock now would add nothing
            "locked_now": bool(locks)
            and st["ready"]
            and _fp_now(c, st) == locks[-1]["fingerprint"],
            "job": job or None,
            "locks": [
                {
                    "version": x["version"],
                    "fingerprint": x["fingerprint"],
                    "at": x["at"],
                    "words": x["words"],
                }
                for x in locks
            ],
        }
    return v


# ---------------------------------------------------------------- Claude's proposal


_CATALOGUE = {}


def catalogue():
    if not _CATALOGUE:
        _CATALOGUE.update(reader({"do": "catalogue"}))
    return dict(_CATALOGUE)


ASK = """WRITE THE CONDITION
You turn one line of a trader, in his words, into one condition over the facts the engine gives at a 5m close. Use only the
facts below, with their timeframes, fields and values. Never add a reason he did not say. When the facts cannot say what
the line says, do not approximate it: answer CANNOT and say in one short sentence what fact is missing.

THE FORMAT (JSON, nothing else)
context or point of interest: {"steps": [{"checks": [check], "wait": closes it may wait after the step before, "keep": {"name": ref}}]}
"wait" is a whole number of closes above 0, and only on a step that follows another: leave it out of the first step, and
out of any step he gave no time limit
entry, stop, target: {"level": {"ref": ref, "pct": offset in percent}} or, for the target, {"level": {"r": R from the entry}}
invalidation: {"checks": [check]}
check: {"ref": ref, "is": value} or {"ref": ref, "isnt": value} or {"ref": ref, "exists": true} or {"ref": ref, "within": ms} or {"ref": ref, "op": ">", "than": number or ref}
ref: {"fact": "session" | "price" | "t"} or {"fact": "day" | "weekly", "field": name} or {"tf": "5m", "fact": name, "field": name, "where": {"field": value}} or {"kept": name, "field": name}
either one: {"any": [check, check]} holds when one of its checks holds ("the previous day's high or its low")
by the trade's side: wherever a field, a "where" value or a compared value goes, {"long": a, "short": b} is a on a buy and b
on a sell ("in the direction" of a break or a swing: {"long": 1, "short": -1}, a direction is 1 up and -1 down, "beyond the leg": its low on a buy, its high on a
sell, "the opposite side": the high on a buy, the low on a sell)
a trigger on the entry: the entry line may be {"steps": [step], "level": {"at": "close"}}: its steps come after the others,
and the trade enters at the close they hold"""


def ask(part, words, known, history=None, open_value=None):
    lines = [
        ASK,
        "",
        "THE FACTS",
        json.dumps(catalogue()),
        "",
        f"PART: {part}",
        f"LINE: {words}",
    ]
    if known:
        lines.append(f"NAMES KEPT BY HIS OTHER LINES: {', '.join(known)}")
    if open_value:
        lines.append(
            f"THE FAMILY LEAVES OPEN: {open_value}. Write {{open}} where that value goes"
        )
    for h in history or []:
        lines += ["", "YOUR EARLIER PROPOSAL", h["words"], "HIS CORRECTION", h["asked"]]
    lines += ["", "ANSWER: the JSON of the condition, or CANNOT: <the missing fact>"]
    try:
        text = claude_runner.ask_claude("\n".join(lines))
    except HttpError as e:
        raise C.Problem(
            409 if e.code == "stopped" else 502,
            "stopped" if e.code == "stopped" else "claude-unavailable",
            "Claude did not answer",
            f"{e.message} Nothing was written.",
        ) from None
    return text


def proposal(part, text, known):
    """(condition, words, gap) from Claude's answer: checked and said back by the reader. A condition the reader refuses is
    a gap with what was wrong, never kept half right."""
    t = str(text).strip()
    m = re.match(r"^CANNOT\s*:?\s*(.+)$", t, re.I | re.S)
    if m:
        gap = m.group(1).strip().splitlines()[0][:300]
        return None, "The system cannot check this yet.", gap
    j = t[t.find("{") : t.rfind("}") + 1] if "{" in t else ""
    try:
        cond = json.loads(j)
    except ValueError:
        return (
            None,
            "The system cannot check this yet.",
            "The proposal could not be read.",
        )
    got = reader({"do": "check", "part": part, "condition": cond, "known": known})
    if got["problems"]:
        return (
            None,
            "The system cannot check this yet.",
            ". ".join(got["problems"])[:300],
        )
    return cond, got["words"], None


def _known(c, lid):
    """The names the other kept conditions keep (a stop can sit on what a context line kept)."""
    out = []
    for x in c["lines"].values():
        cond = (x.get("condition") or {}).get("condition")
        if x["id"] != lid and cond and cond.get("steps"):
            out += [k for st in cond["steps"] for k in (st.get("keep") or {})]
    return sorted(set(out))


# ---------------------------------------------------------------- the routes


def _answer(c):
    return 200, {}, H.view(_blank(c))  # simulator_how's view adds this module's part


def route(method, cid, rest, headers, read_body):
    """Called by simulator_how.route for the addresses it does not answer itself."""
    kind, oid, what = rest[0], rest[1], rest[2] if len(rest) > 2 else None
    more = rest[3] if len(rest) > 3 else None
    key = C._need_key(headers)
    body = C._body(read_body)
    c = _blank(C.course(cid))
    if c["status"] != "locked":
        raise C._not_playing("changes how you trade")
    if kind == "lines" and what == "condition" and method == "POST":
        return _line(c, oid, more, key, body)
    if kind == "families" and what == "condition" and method == "POST":
        return _family(c, oid, more, key, body)
    if (
        kind == "setups"
        and method == "POST"
        and what in ("bar", "count", "lock", "fill")
    ):
        return {"bar": _bar, "count": _count_route, "lock": _lock, "fill": _fill_route}[
            what
        ](c, oid, key, body)
    raise C.Problem(
        405,
        "method-not-allowed",
        "Not allowed",
        "This address does not take that request.",
    )


def _replayed(cid, key):
    if C.LOG.key_used(cid, key):
        return 200, {"Idempotent-Replayed": "true"}, H.view(_blank(C.course(cid)))
    return None


def _line(c, lid, more, key, body):
    cid, x = c["id"], c["lines"][lid]
    r = _replayed(cid, key)
    if r:
        return r
    cur = x.get("condition")
    if more == "keep":
        if not cur:
            raise C.Problem(
                409,
                "no-condition",
                "No condition yet",
                "Ask for the line's condition first.",
            )
        if cur["gap"]:
            raise C.Problem(
                409,
                "condition-gap",
                "Nothing to keep",
                "The system cannot check this line yet. It is counted as a gap.",
            )
        with C.LOG.hold(cid):
            if cur["status"] == "proposed":
                C._write(cid, key, "condition.kept", {"line": lid})
            return _answer(C.course(cid))
    if x["status"] != "kept":
        raise C.Problem(
            409,
            "line-not-kept",
            "Keep the line first",
            "A line gets its condition once you keep it.",
        )
    if more == "write":
        # written by him, part by part, as the reader's grammar takes it: the reader checks it and says it back, Claude is
        # never asked, so it works with AI switched off (plan-additions A5). He keeps it as he keeps a proposal
        cond = body.get("condition")
        if not isinstance(cond, dict):
            H._bad("/condition", "the condition, as the reader writes it")
        got = reader(
            {
                "do": "check",
                "part": x["part"],
                "condition": cond,
                "known": _known(c, lid),
            }
        )
        if got["problems"]:
            raise C.Problem(
                422,
                "condition-refused",
                "The reader cannot check this",
                ". ".join(got["problems"])[:300],
                [{"pointer": "/condition", "detail": got["problems"][0][:200]}],
            )
        with C.LOG.hold(cid):
            if C.LOG.key_used(cid, key):
                return _replayed(cid, key)
            C._write(
                cid,
                key,
                "condition.proposed",
                {
                    "line": lid,
                    "condition": cond,
                    "words": got["words"],
                    "gap": None,
                    "by": "hand",
                },
            )
            return _answer(C.course(cid))
    history, asked = [], None
    if more == "correct":
        w = body.get("words")
        if not isinstance(w, str) or not 1 <= len(w.strip()) <= H.WORDS_MAX:
            H._bad("/words", f"what is wrong with it, 1 to {H.WORDS_MAX} characters")
        if not cur:
            raise C.Problem(
                409,
                "no-condition",
                "No condition yet",
                "Ask for the line's condition first.",
            )
        asked = w.strip()
        history = [
            {"words": y["words"], "asked": y["asked"]}
            for y in (x.get("condition_earlier") or []) + [cur]
            if y.get("asked")
        ]
        history.append({"words": cur["words"], "asked": asked})
    elif more is None:
        if cur:
            raise C.Problem(
                409,
                "condition-there",
                "The condition is there",
                "A line's condition is proposed once. Correct it in your words.",
            )
    else:
        raise C.Problem(404, "not-found", "Not found", "No such address in the API.")
    known = _known(c, lid)
    cond, words, gap = proposal(
        x["part"], ask(x["part"], x["words"], known, history), known
    )
    with C.LOG.hold(cid):
        if C.LOG.key_used(cid, key):
            return _replayed(cid, key)
        now = (_blank(C.course(cid))["lines"][lid].get("condition") or {}).get("n")
        if now != (cur or {}).get(
            "n"
        ):  # another request wrote its condition while Claude answered this one
            raise C.Problem(
                409,
                "condition-changed",
                "The condition changed",
                "Another request wrote it meanwhile. Read the page again.",
            )
        if more == "correct":
            C._write(cid, key, "condition.corrected", {"line": lid, "words": asked})
            C._write(
                cid,
                f"{C.SERVER_KEY}cond|{key}",
                "condition.proposed",
                {
                    "line": lid,
                    "condition": cond,
                    "words": words,
                    "gap": gap,
                    "asked": asked,
                },
            )
        else:
            C._write(
                cid,
                key,
                "condition.proposed",
                {"line": lid, "condition": cond, "words": words, "gap": gap},
            )
        return _answer(C.course(cid))


def _family(c, fid, more, key, body):
    cid, f = c["id"], c["families"][fid]
    r = _replayed(cid, key)
    if r:
        return r
    if f["status"] != "named":
        raise C.Problem(
            409,
            "family-not-named",
            "Name the family first",
            "A family's line gets its condition once you name it.",
        )
    cur = f.get("condition")
    if more == "keep":
        if not cur:
            raise C.Problem(
                409,
                "no-condition",
                "No condition yet",
                "Ask for the family's condition first.",
            )
        if cur["gap"]:
            raise C.Problem(
                409,
                "condition-gap",
                "Nothing to keep",
                "The system cannot check this line yet. It is counted as a gap.",
            )
        with C.LOG.hold(cid):
            if cur["status"] == "proposed":
                C._write(cid, key, "family.condition.kept", {"family": fid})
            return _answer(C.course(cid))
    history = []
    if more == "correct":
        w = body.get("words")
        if not isinstance(w, str) or not 1 <= len(w.strip()) <= H.WORDS_MAX:
            H._bad("/words", f"what is wrong with it, 1 to {H.WORDS_MAX} characters")
        if not cur:
            raise C.Problem(
                409,
                "no-condition",
                "No condition yet",
                "Ask for the family's condition first.",
            )
        history = [{"words": cur["words"], "asked": w.strip()}]
    elif more is None and cur:
        raise C.Problem(
            409,
            "condition-there",
            "The condition is there",
            "A family's condition is proposed once. Correct it in your words.",
        )
    cond, words, gap = proposal(
        "context", ask("context", f["line"], [], history, f["open"]), []
    )
    with C.LOG.hold(cid):
        if C.LOG.key_used(cid, key):
            return _replayed(cid, key)
        now = (_blank(C.course(cid))["families"][fid].get("condition") or {}).get("n")
        if now != (cur or {}).get(
            "n"
        ):  # another request wrote its condition while Claude answered this one
            raise C.Problem(
                409,
                "condition-changed",
                "The condition changed",
                "Another request wrote it meanwhile. Read the page again.",
            )
        C._write(
            cid,
            key,
            "family.condition.proposed",
            {"family": fid, "condition": cond, "words": words, "gap": gap},
        )
        return _answer(C.course(cid))


def _named(c, sid):
    s = c["setups"][sid]
    if s["status"] != "named":
        raise C.Problem(
            409, "setup-not-named", "Not a setup yet", "Name the setup first."
        )
    return s


def _bar(c, sid, key, body):
    _named(c, sid)
    lo, hi = body.get("low"), body.get("high")
    if (
        not all(
            isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= 100000
            for v in (lo, hi)
        )
        or lo > hi
    ):
        H._bad(
            "/low",
            "the fewest and the most times a year a market it should appear, 0 or more, the fewest first",
        )
    with C.LOG.hold(cid := c["id"]):
        H._write_once(cid, key, "bar.set", {"setup": sid, "low": lo, "high": hi})
        return _answer(C.course(cid))


def _fill_route(c, sid, key, body):
    s = _named(c, sid)
    v = body.get("value")
    if not isinstance(v, str) or v.strip() not in FILLS:
        H._bad("/value", f"one of {', '.join(FILLS)}")
    fam = c["families"].get(s.get("family") or "")
    if not fam or fam["status"] != "named":
        raise C.Problem(
            409,
            "no-family",
            "Not in a family",
            "A setup fills its family's open value once it is in a named family.",
        )
    with C.LOG.hold(cid := c["id"]):
        H._write_once(cid, key, "setup.filled", {"setup": sid, "value": v.strip()})
        return _answer(C.course(cid))


def _current(c, sid):
    """(the setup as it stands, its fingerprint, its words). Refused when it is not ready."""
    st = setup_of(c, sid)
    if not st["ready"]:
        what = (
            f"its {', '.join(st['missing'])}"
            if st["missing"]
            else f"{st['waiting']} lines whose condition is not kept"
        )
        raise C.Problem(
            409,
            "conditions-not-kept",
            "Not ready",
            f"Keep the condition of each of its lines first. It lacks {what}.",
        )
    got = reader({"do": "setup", "setup": st["setup"]})
    if got["problems"]:
        raise C.Problem(
            409,
            "setup-unreadable",
            "The reader refuses it",
            ". ".join(got["problems"])[:500],
        )
    return st["setup"], fingerprint(c, st["setup"]), got["words"]


def _count_route(c, sid, key, body):
    _named(c, sid)
    cid = c["id"]
    if not c["bars"].get(sid):
        raise C.Problem(
            409,
            "bar-first",
            "Your bar first",
            "Write how often a year a market it should appear before you see its count.",
        )
    r = _replayed(cid, key)
    if r:
        return r
    # the part it counts on (PLAN.md Chapter 2): Study unless he asks for Check or the Exam. Only counts are read there
    part = (body or {}).get("part", "study")
    if part not in ("study", "check", "exam"):
        raise C.Problem(
            422,
            "invalid",
            "A value is not allowed",
            "part is study, check or exam",
            [{"pointer": "/part", "detail": "study, check or exam"}],
        )
    setup, fp, _ = _current(c, sid)
    sp = span(c)
    if not sp:
        raise C.Problem(
            409,
            "no-history",
            "No history to count on",
            "No market has readable days before the exam's months.",
        )
    with _jobs_lock:
        if (cid, sid) in _jobs and _jobs[(cid, sid)].get("state") == "running":
            raise C.Problem(
                409, "count-running", "The count is running", "Wait for it to end."
            )
        _jobs[(cid, sid)] = {"state": "running", "done": 0, "of": len(sp)}
    with C.LOG.hold(cid):
        # the request is written at once: a retry with its key answers as it did, never a second count
        C._write(cid, key, "count.asked", {"setup": sid, "fingerprint": fp})
    threading.Thread(
        target=_count,
        args=(cid, sid, fp, setup, sp, key, part),
        daemon=True,
        name=f"count-{sid}",
    ).start()
    return 202, {}, H.view(_blank(C.course(cid)))


def _lock(c, sid, key, body):
    s = _named(c, sid)
    cid = c["id"]
    r = _replayed(cid, key)
    if r:
        return r
    v = H.view(c)
    if not next(x for x in v["setups"] if x["id"] == sid)["settled"]:
        raise C.Problem(
            409,
            "not-settled",
            "Its lines have not settled",
            "A setup is locked once its lines settle.",
        )
    setup, fp, words = _current(c, sid)
    with C.LOG.hold(cid):
        tried = [x["fingerprint"] for x in c["counts"].get(sid) or []]
        C._write(
            cid,
            key,
            "setup.locked",
            {
                "setup": s["id"],
                "fingerprint": fp,
                "conditions": setup,
                "words": words,
                "checked_on": {"counts": len([f for f in tried if f == fp])},
                "versions": {**versions(), "player": PLAYER},
            },
        )
        return _answer(C.course(cid))
