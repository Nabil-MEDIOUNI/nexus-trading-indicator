"""The path of a simulation (docs/simulator.md, The path): what it learned of how he finds his trades, and which level is
open. Read from the course as its events fold it, never stored, so a level can never open without its evidence.

A trade is a position he placed on a day. Its reasons are his own words, read by Claude from his talk and kept only once
he confirms them. A setup is a group of his trades he named and wrote in his words. The four levels:

1. Trade and explain: open until his reasons stop growing (saturation): MIN_TRADES explained trades at least, and the last
   QUIET of them brought no reason he had not given before.
2. Write your setups: open while a trade explained before his last setup was written belongs to no setup he keeps.
3. Trade by your setups: open until FOLLOW of his last CHECKS checked trades followed the setup they were checked against.
   He names a trade's setup while it is open, never after its result.
4. Measure: open until every setup he keeps has SETUP_TRADES trades or more since level 3 passed (every trade he named it
   for, followed or not), a result above 0 R on average, and the Kraken account played over them (trader_book, the firm's
   three limits) passed once.

Then the simulation can graduate into a system, on his word (POST .../graduate). No count of days opens anything."""

import hashlib
import re

MIN_TRADES = (
    15  # Guest, Bunce and Johnson (2006): most reasons came in the first 12 cases
)
QUIET = 8  # the last trades in a row that must bring nothing new
CHECKS = 20  # the last checked trades level 3 reads
FOLLOW = 18  # of them, how many must follow their setup (9 in 10)
SETUP_TRADES = 30  # a setup's trades before its average means much
PARTS = (
    "context",
    "where",
    "entry",
    "stop",
    "target",
    "pass",
)  # a setup's parts, each in his words
PART_MAX, NAME_MAX, WORDS_MAX = 500, 40, 300
REASON_ID = re.compile(r"^w[0-9a-f]{8}$")
SETUP_ID = re.compile(r"^s[0-9a-z]{4,16}$")


def reason_id(words):
    """A reason's id from his words: the same words, whatever their case or spaces, are the same reason."""
    key = " ".join(str(words).lower().split())
    return "w" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:8]


def trade_key(rid, i):
    """A trade's key: its round and its place among the round's positions (never a time, so the same shown and true)."""
    return f"{rid}#{i}"


def trade_keys(c):
    return {
        trade_key(rid, i)
        for rid, r in c["rounds"].items()
        for i, _ in enumerate(r.get("positions") or [])
    }


def trades(c):
    """Every position of the course in the order he placed them, each with its key, its result and what he said of it."""
    out = []
    for rid, r in c["rounds"].items():
        for i, p in enumerate(r.get("positions") or []):
            closed = p.get("closed") or {}
            out.append(
                {
                    "key": trade_key(rid, i),
                    "round": rid,
                    "at": p["at"],
                    "n": p.get("n", 0),
                    "side": p["side"],
                    "R": closed.get("R")
                    if closed.get("exit") in ("stop", "target")
                    else None,
                    "closed_at": closed.get("closed_at"),
                    "reasons": list(p.get("reasons") or []),
                    "check": p.get("check"),
                }
            )
    return sorted(out, key=lambda t: (t["n"], t["at"]))


def _setups(c):
    return [s for s in (c.get("setups") or {}).values()]


def path(c, account=None):
    """The levels and what fills them: {level, levels, reasons, setups, checks, measure, can_graduate}."""
    ts = trades(c)
    explained = [t for t in ts if t["reasons"]]
    # level 1: a trade is new when it is the first explained trade to give one of its reasons
    first, news = {}, []
    for t in explained:
        new = False
        for w in t["reasons"]:
            if w not in first:
                first[w] = t["key"]
                new = True
        news.append(new)
    quiet, pass1 = (
        0,
        None,
    )  # once passed, level 1 stays passed: a new reason later goes into a setup
    for i, new in enumerate(news):
        quiet = 0 if new else quiet + 1
        if pass1 is None and i + 1 >= MIN_TRADES and quiet >= QUIET:
            pass1 = explained[i]["n"]
    done1 = pass1 is not None
    # level 2: every trade explained before his newest setup was first written is in a setup he keeps. An edit of a
    # setup never moves that point (a review, 2026-11-22: a typo fixed at level 4 sent him back to level 2)
    setups = _setups(c)
    keep = [s for s in setups if not s.get("retired")]
    last_written = max((s.get("first_n", s["n"]) for s in setups), default=0)
    in_setup = {k for s in keep for k in s["trades"]}
    before = [t for t in explained if t["n"] < last_written]
    loose = [t["key"] for t in before if t["key"] not in in_setup]
    done2 = done1 and bool(keep) and all(t["key"] in in_setup for t in before)
    # level 3: the trades checked against a setup since level 1 passed, the last CHECKS of them
    checked = (
        [
            t
            for t in ts
            if t["check"]
            and (t["check"].get("follows") is not None or t["closed_at"] is not None)
            and t["n"] > pass1
        ]
        if done2
        else []
    )
    follows, passed3_at = 0, None
    for i in range(len(checked)):
        window = checked[max(0, i + 1 - CHECKS) : i + 1]
        if (
            len(window) >= CHECKS
            and sum(1 for t in window if t["check"]["follows"]) >= FOLLOW
        ):
            passed3_at = checked[i]["n"]
            break
    last = checked[-CHECKS:]
    follows = sum(1 for t in last if t["check"]["follows"])
    done3 = passed3_at is not None
    # level 4: each setup he keeps, measured on every trade he named it for since level 3 passed, followed or not, and
    # the account over them. He names the setup while the trade is open, so a loser can never be left out afterwards
    # A setup whose words changed is measured afresh: only its trades after its parts last changed count (a new name alone
    # changes nothing), so a reworked setup never keeps the record of the words it left
    since = {s["id"]: s.get("parts_n", s["n"]) for s in keep}
    measured = [
        t
        for t in ts
        if done3
        and t["n"] > passed3_at
        and t["check"]
        and t["check"].get("setup") in since
        and t["n"] > since[t["check"]["setup"]]
        and t["R"] is not None
    ]
    per = []
    for s in keep:
        rs = [t["R"] for t in measured if t["check"]["setup"] == s["id"]]
        per.append(
            {
                "id": s["id"],
                "trades": len(rs),
                "total_R": round(sum(rs), 2),
                "average_R": round(sum(rs) / len(rs), 3) if rs else None,
                "at_target": sum(1 for x in rs if x > 0),
            }
        )
    acct = _account(measured, account)
    done4 = (
        done3
        and bool(per)
        and all(x["trades"] >= SETUP_TRADES and (x["average_R"] or 0) > 0 for x in per)
        and acct["passed"] > 0
    )
    level = 1 + sum(1 for d in (done1, done2, done3, done4) if d)
    stats = {x["id"]: x for x in per}
    return {
        "level": min(level, 4),
        "done": [done1, done2, done3, done4],
        "graduated": c.get("status") == "graduated",
        # the setup a rework reopened the simulation for, while its words have not changed since
        "rework": next(
            (
                w["setup"]
                for w in reversed(c.get("reworks") or [])
                if w["setup"] in (c.get("setups") or {})
                and not c["setups"][w["setup"]].get("retired")
                and c["setups"][w["setup"]].get("parts_n", c["setups"][w["setup"]]["n"])
                <= w["n"]
            ),
            None,
        )
        if c.get("status") == "locked"
        else None,
        "can_graduate": done4
        and c.get("status") == "locked"
        and not _rework_pending(c),
        "trades": len(ts),
        "explained": len(explained),
        "to_explain": [t["key"] for t in ts if not t["reasons"] and t["R"] is not None],
        "quiet": quiet,
        "rules": {
            "min_trades": MIN_TRADES,
            "quiet": QUIET,
            "checks": CHECKS,
            "follow": FOLLOW,
            "setup_trades": SETUP_TRADES,
        },
        "reasons": sorted(
            (
                {
                    "id": w,
                    "words": (c.get("reasons") or {}).get(w, {}).get("words", ""),
                    "trades": sum(1 for t in explained if w in t["reasons"]),
                }
                for w in first
            ),
            key=lambda x: (-x["trades"], x["words"].lower()),
        ),
        "setups": [
            {
                "id": s["id"],
                "name": s["name"],
                "parts": s["parts"],
                "trades": list(s["trades"]),
                "retired": bool(s.get("retired")),
                "measure": stats.get(s["id"]),
            }
            for s in setups
        ],
        "loose": loose,
        "checks": {"checked": len(checked), "last": len(last), "follows": follows},
        "account": acct,
    }


def summary(c):
    """What the list of simulations says of each: its level and its counts. The account is not played here (the list
    stays fast), so a simulation ready to graduate still reads level 4 until it does."""
    p = path(c, account=False)
    return {
        "level": p["level"],
        "trades": p["trades"],
        "reasons": len(p["reasons"]),
        "setups": sum(1 for s in p["setups"] if not s["retired"]),
    }


def _rework_pending(c):
    """A reworked setup whose words have not changed since its rework."""
    for w in reversed(c.get("reworks") or []):
        s = (c.get("setups") or {}).get(w["setup"])
        if s and not s.get("retired") and s.get("parts_n", s["n"]) <= w["n"]:
            return True
    return False


def _account(measured, account=None):
    """The Kraken account over the measured trades, played by the one book (trader_book): how many passed and ended.
    account False: not played (the list's summary)."""
    if account is False:
        return {"passed": 0, "failed": 0, "equity_pct": 0.0, "playing": 0}
    import trader_book

    items = [
        {
            "id": t["key"],
            "entry": 1,
            "orderAt": t["at"],
            "result": {"R": t["R"], "at": t["closed_at"] or t["at"]},
        }
        for t in measured
    ]
    try:
        if account is None:
            import accounts_api

            account = accounts_api.book_config()
        out = trader_book.book(items, account)
    except Exception:  # noqa: BLE001 - an account that cannot be played is said as none played
        return {"passed": 0, "failed": 0, "equity_pct": 0.0, "playing": 0}
    accs = out["accounts"]
    return {
        "passed": sum(1 for a in accs if a.get("result") == "passed"),
        "failed": sum(1 for a in accs if a.get("result") == "failed"),
        "equity_pct": out["state"]["equityPct"],
        "playing": out["state"]["account"],
    }


def check_reasons(reasons):
    """His confirmed reasons from a request: [{"id"?, "words"}], 1 to 12 of them, or a list of errors."""
    errors = []
    if not isinstance(reasons, list) or not 1 <= len(reasons) <= 12:
        return None, [{"pointer": "/reasons", "detail": "1 to 12 reasons"}]
    out = []
    for i, x in enumerate(reasons):
        words = x.get("words") if isinstance(x, dict) else None
        if not isinstance(words, str) or not 1 <= len(words.strip()) <= WORDS_MAX:
            errors.append(
                {
                    "pointer": f"/reasons/{i}/words",
                    "detail": f"1 to {WORDS_MAX} characters",
                }
            )
            continue
        rid = x.get("id")
        if rid is not None and (not isinstance(rid, str) or not REASON_ID.match(rid)):
            errors.append({"pointer": f"/reasons/{i}/id", "detail": "a reason's id"})
            continue
        out.append({"id": rid or reason_id(words), "words": " ".join(words.split())})
    seen, uniq = set(), []
    for x in out:
        if x["id"] not in seen:
            seen.add(x["id"])
            uniq.append(x)
    return uniq, errors


def check_setup(body, known_trades):
    """A setup from a request: {name, parts: {part: words}, trades: [keys]}, or a list of errors."""
    errors = []
    name = body.get("name")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= NAME_MAX:
        errors.append({"pointer": "/name", "detail": f"1 to {NAME_MAX} characters"})
    parts = body.get("parts")
    if not isinstance(parts, dict) or set(parts) - set(PARTS):
        errors.append({"pointer": "/parts", "detail": "its parts: " + ", ".join(PARTS)})
        parts = {}
    for p in PARTS:
        v = parts.get(p, "")
        if not isinstance(v, str) or len(v) > PART_MAX:
            errors.append(
                {"pointer": f"/parts/{p}", "detail": f"up to {PART_MAX} characters"}
            )
    if not any(isinstance(parts.get(p), str) and parts[p].strip() for p in PARTS):
        errors.append(
            {"pointer": "/parts", "detail": "one part at least in your words"}
        )
    keys = body.get("trades", [])
    if not isinstance(keys, list) or any(k not in known_trades for k in keys):
        errors.append({"pointer": "/trades", "detail": "trades of this simulation"})
        keys = []
    if errors:
        return None, errors
    return {
        "name": " ".join(name.split()),
        "parts": {p: (parts.get(p) or "").strip() for p in PARTS},
        "trades": list(dict.fromkeys(keys)),
    }, []
