"""A graduated system's rules (docs/simulator.md, After graduation): each setup the trader wrote in his words, written as code
by Claude for the detector and the backtest, said back condition by condition, checked against his own trades, kept only
on his word.

A rule is his data: cockpit/data/systems/<system>/rules/<setup>/ holds draft.js (Claude's last draft), live.js (the one he
kept) and rule.json (its words, its check, its version). cockpit/data/systems/<system>/setups.json lists the kept rules in
the detector's format (tools/detect-live.js). A module is built on the kit only (tools/rule-kit.js): the code is refused
when it reaches for anything else (a file, a process, the network), and when it finds other trades scanned day by day
than scanned whole (it read a candle after its moment, tools/rule-run.js).

  GET  /api/v1/systems/{id}/rules                    every setup he keeps, with its rule's state
  POST /api/v1/systems/{id}/rules/{setup}/draft      Claude writes the rule: {"note"?} (his words on the last draft)
  POST /api/v1/systems/{id}/rules/{setup}/keep       the draft becomes the rule the system runs"""

import json
import os
import re
import subprocess
import tempfile
import threading

import shared

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.normpath(os.path.join(HERE, ".."))
KIT = os.path.join(COCKPIT, "tools", "rule-kit.js")
TOOL = os.path.join(COCKPIT, "tools", "rule-run.js")
CODE_MAX = 20000
NEAR = (
    30 * 60000
)  # a rule's trade finds his when it is on the same side within 30 minutes of his entry
_LOCK = threading.Lock()
# what a rule may not reach for: it reads the kit and the candles it is given, nothing else
FORBIDDEN = re.compile(
    r"child_process|\bfs\b|\bnet\b|\bhttp|process\.|\beval\b|\bFunction\s*\(|import\s*\(|__dirname|globalThis|\bfetch\b"
)


def root():
    return os.path.join(shared.JOURNAL_DIR, "systems")


def rule_dir(cid, sid):
    return os.path.join(root(), cid, "rules", sid)


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path, data, text=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write(data if text else json.dumps(data, indent=1))
    os.replace(tmp, path)


def rule_of(cid, sid):
    """A rule's record: {state: none | draft | live, says, check, version, draft_says, draft_check, note}."""
    return _read(os.path.join(rule_dir(cid, sid), "rule.json"), {}) or {}


def rules(c):
    """Every setup he keeps, with its rule's record."""
    out = []
    for s in (c.get("setups") or {}).values():
        if s.get("retired"):
            continue
        r = rule_of(c["id"], s["id"])
        out.append(
            {
                "setup": s["id"],
                "name": s["name"],
                "parts": s["parts"],
                "state": "live"
                if r.get("version")
                else "draft"
                if r.get("draft_says")
                else "none",
                "version": r.get("version") or 0,
                "says": r.get("says") or [],
                "check": r.get("check"),
                "draft": {
                    "says": r["draft_says"],
                    "check": r.get("draft_check"),
                    "note": r.get("note"),
                }
                if r.get("draft_says")
                else None,
            }
        )
    return out


def his_trades(c, sid):
    """His trades of a setup in the simulation, in true times: the ones he put in it at level 2 and the ones he named it
    for at level 3 and 4. {coin, date, at, side}."""
    s = (c.get("setups") or {}).get(sid) or {}
    keys = set(s.get("trades") or [])
    out = []
    for rid, r in c["rounds"].items():
        for i, p in enumerate(r.get("positions") or []):
            if f"{rid}#{i}" in keys or (p.get("check") or {}).get("setup") == sid:
                out.append(
                    {
                        "coin": r["coin"],
                        "date": r["date"],
                        "at": p["at"],
                        "side": 1 if p["side"] == "long" else -1,
                    }
                )
    return out


def guard(code):
    """The module's code, or the reason it is refused."""
    if not isinstance(code, str) or not code.strip():
        return None, "Claude wrote no code."
    if len(code) > CODE_MAX:
        return None, "The rule's code is too long."
    if "exports.scan" not in code:
        return None, "The rule has no scan function."
    reqs = re.findall(r"require\s*\(([^)]*)\)", code)
    if any(r.strip() != "KIT" for r in reqs):
        return None, "The rule reads something other than the kit."
    if FORBIDDEN.search(code):
        return None, "The rule reaches for a file, a process or the network."
    return code.replace("require(KIT)", "require(" + json.dumps(KIT) + ")"), None


def run(module, spans, daily=True, timeout=600):
    """tools/rule-run.js on the spans: {trades, errors, differ}."""
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, "spans.json")
        with open(f, "w", encoding="utf-8") as h:
            json.dump(spans, h)
        args = ["node", "--no-warnings", TOOL, os.path.abspath(module), f] + (
            ["--daily"] if daily else []
        )
        p = subprocess.run(
            args, capture_output=True, text=True, timeout=timeout, cwd=COCKPIT
        )
    if p.returncode != 0:
        return {
            "trades": [],
            "errors": [(p.stderr or "the rule could not run").strip()[-300:]],
            "differ": [],
        }
    return json.loads(p.stdout or "{}")


def day_spans(trades):
    """The Berlin days of his trades, each from midnight to midnight, one span a market and a day."""
    import simulator_rounds as S

    seen, out = set(), []
    for t in trades:
        if (t["coin"], t["date"]) in seen:
            continue
        seen.add((t["coin"], t["date"]))
        start, _ = S.day_bounds(t["date"])
        a = start - 7 * 3600000  # the day's 07:00 back to its midnight
        out.append({"coin": t["coin"], "from": a, "to": a + 86400000})
    return out


def check(c, sid, module):
    """The rule against his own trades of the setup: {found, of, extra, lookahead, errors}."""
    mine = his_trades(c, sid)
    if not mine:
        return {"found": 0, "of": 0, "extra": 0, "lookahead": False, "errors": []}
    days = day_spans(mine)
    # three days around each of his days: a span of one day reads the same whole or day by day, so a rule that peeks at
    # a later candle shows only over more days. Its trades are counted on his days alone
    got = run(
        module,
        [
            {"coin": d["coin"], "from": d["from"] - 86400000, "to": d["to"] + 86400000}
            for d in days
        ],
    )
    mine_days = [(d["coin"], d["from"], d["to"]) for d in days]
    rows = list(
        {  # spans of days side by side overlap: each trade once
            (f.get("coin"), f["orderAt"], f.get("side")): f
            for f in got.get("trades") or []
            if any(
                f.get("coin") == k and a < f["orderAt"] <= z for k, a, z in mine_days
            )
        }.values()
    )
    used, found = set(), 0
    for t in mine:
        for i, f in enumerate(rows):
            if (
                i not in used
                and f.get("coin") == t["coin"]
                and f.get("side") == t["side"]
                and abs(f["orderAt"] - t["at"]) <= NEAR
            ):
                used.add(i)
                found += 1
                break
    return {
        "found": found,
        "of": len(mine),
        "extra": len(rows) - len(used),
        "lookahead": bool(got.get("differ")),
        "errors": (got.get("errors") or [])[:3],
    }


def draft(c, sid, note=None):
    """Claude writes the rule from the setup's words: the draft is saved and checked, never run by the system."""
    import claude_runner
    import simulator_talk as T

    s = (c.get("setups") or {}).get(sid)
    reply = claude_runner.ask_claude(
        T.rule_prompt(c, s, his_trades(c, sid), note), raw=True
    )
    code, says = T.parse_rule(reply)
    code, why = guard(code)
    if why:
        return {"refused": why}
    d = rule_dir(c["id"], sid)
    _write(os.path.join(d, "draft.js"), code, text=True)
    result = check(c, sid, os.path.join(d, "draft.js"))
    with _LOCK:
        r = rule_of(c["id"], sid)
        r.update(
            draft_says=says or ["Claude said nothing of its conditions."],
            draft_check=result,
            note=note,
        )
        _write(os.path.join(d, "rule.json"), r)
    return {"says": r["draft_says"], "check": result}


def keep(c, sid):
    """His word: the draft becomes the rule the system runs, and the system's setups file lists it for the detector."""
    d = rule_dir(c["id"], sid)
    with _LOCK:
        r = rule_of(c["id"], sid)
        if not r.get("draft_says") or not os.path.exists(os.path.join(d, "draft.js")):
            return {
                "refused": "There is no draft to keep. Let Claude write the rule first."
            }
        if (r.get("draft_check") or {}).get("lookahead"):
            return {
                "refused": "This draft reads candles after its moment. Let Claude write it again."
            }
        with open(os.path.join(d, "draft.js"), encoding="utf-8") as f:
            _write(os.path.join(d, "live.js"), f.read(), text=True)
        r.update(
            says=r.pop("draft_says"),
            check=r.pop("draft_check", None),
            version=(r.get("version") or 0) + 1,
        )
        r.pop("note", None)
        _write(os.path.join(d, "rule.json"), r)
        os.remove(os.path.join(d, "draft.js"))
        setups_file(c)
    return {"kept": r["version"]}


def setups_file(c):
    """cockpit/data/systems/<system>/setups.json: every kept rule in the detector's format."""
    out = []
    for s in (c.get("setups") or {}).values():
        live = os.path.join(rule_dir(c["id"], s["id"]), "live.js")
        if s.get("retired") or not os.path.exists(live):
            continue
        out.append(
            {
                "key": s["id"],
                "name": s["name"],
                "module": os.path.abspath(live),
                "system": c["id"],
            }
        )
    _write(os.path.join(root(), c["id"], "setups.json"), {"setups": out})
    return out
