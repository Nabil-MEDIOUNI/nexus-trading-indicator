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


FADE_TRADES = 30  # a setup fades when its last 30 forward trades average 0 R or less (docs/simulator.md, After graduation)


def forward(cid, name):
    """A setup's forward test: its live trades that ended, {n, avg_R, fading} over the last FADE_TRADES."""
    import backtest_store

    rs = [
        x
        for x in backtest_store.backtest_trades(shared.REVIEWS_DIR)
        if x.get("source") == "live"
        and x.get("system") == cid
        and x.get("setup") == name
        and isinstance((x.get("result") or {}).get("R"), (int, float))
    ]
    rs.sort(key=lambda x: x["orderAt"])
    last = [x["result"]["R"] for x in rs[-FADE_TRADES:]]
    avg = round(sum(last) / len(last), 3) if last else None
    return {"n": len(rs), "avg_R": avg, "fading": len(last) >= FADE_TRADES and avg <= 0}


def rules(c):
    """Every setup he keeps, with its rule's record and its forward test."""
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
                "forward": forward(c["id"], s["name"]),
                "kept_at": r.get("kept_at") if r.get("version") else None,
                "reworked": r.get("reworked") or 0,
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
        import time

        r.update(
            kept_at=int(
                time.time() * 1000
            ),  # a backtest started before it tested other code: it is run again
            says=r.pop("draft_says"),
            check=r.pop("draft_check", None),
            version=(r.get("version") or 0) + 1,
        )
        r.pop("note", None)
        _write(os.path.join(d, "rule.json"), r)
        os.remove(os.path.join(d, "draft.js"))
        setups_file(c)
    return {"kept": r["version"]}


def rework(c, sid):
    """His word: the setup goes back to the Simulator. Its rule stops running (the code is kept as retired-v<n>.js) and the
    system's setups file lists it no more. The simulation reopens (the course.reopened event, written by the route)."""
    d = rule_dir(c["id"], sid)
    with _LOCK:
        r = rule_of(c["id"], sid)
        live = os.path.join(d, "live.js")
        if os.path.exists(live):
            os.replace(live, os.path.join(d, f"retired-v{r.get('version') or 0}.js"))
        r.update(
            version=0, reworked=(r.get("reworked") or 0) + 1, was=r.get("says") or []
        )
        r.pop("says", None)
        r.pop("check", None)
        _write(os.path.join(d, "rule.json"), r)
        setups_file(c)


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


# ---- the system's backtest (docs/simulator.md, After graduation, 2): every kept rule over every readable day before the
# sealed months, one market at a time in the background, each trade played by the one strict player and imported under
# the system. Two bars: all readable years, and the last 5 years alone. The sealed months stay unread here.
SPAN_DAYS = 365  # one span a year: the kit builds its facts once a span (a year of BTC 5m closes: 4.8 s, 2026-11-23)
PLAY_DAYS = (
    56  # a trade is played up to 8 weeks from its order, as a position of the Simulator
)
_RUNNING = set()  # the systems whose backtest runs now


def backtest_path(cid):
    return os.path.join(root(), cid, "backtest.json")


def backtest_state(cid):
    return _read(backtest_path(cid), {"state": "none"}) or {"state": "none"}


def spans_of(dates):
    """A market's readable dates as spans of at most SPAN_DAYS days, each from a Berlin midnight to one, oldest first."""
    import readable_days

    out, cur = [], None
    for d in dates:
        a = readable_days.midnight(d)
        z = readable_days.midnight(readable_days.next_date(d))
        if (
            cur
            and a - cur["from"] < SPAN_DAYS * 86400000
            and a <= cur["to"] + 3 * 86400000
        ):
            cur["to"] = z
        else:
            cur = {"from": a, "to": z}
            out.append(cur)
    return out


def play(f, now):
    """A rule's trade played by the server's one strict player on the stored minutes: its result, or None while unknown.
    Most trades end within hours: the minutes are read a day first, then a week, then 8 weeks, only while it runs on."""
    import backtest_store
    import simulator_blind as B

    for days in (1, 7, PLAY_DAYS):
        end = min(now, f["orderAt"] + days * 86400000)
        got = backtest_store.outcome_from_minutes(
            f, B.minutes(f["coin"], f["orderAt"], end), now
        )
        if got and got.get("exit") in ("stop", "target"):
            return {"exit": got["exit"], "R": got["R"], "at": got["at"]}
        if got and got.get("exit") == "no trade":
            return None
        if end >= now:
            break
    return None


def summary(trades, five_from):
    """{n, avg_R, total_R, win} of the played trades, all years and from five_from on."""

    def one(rows):
        rs = [x["result"]["R"] for x in rows]
        return {
            "n": len(rs),
            "avg_R": round(sum(rs) / len(rs), 3) if rs else None,
            "total_R": round(sum(rs), 2),
            "win": round(sum(1 for r in rs if r > 0) / len(rs), 3) if rs else None,
        }

    played = [x for x in trades if x.get("result")]
    return {
        "all": one(played),
        "last5": one([x for x in played if x["orderAt"] >= five_from]),
    }


def run_backtest(c):
    """The backtest itself, in the calling thread: writes its progress and its result to backtest.json, imports the trades."""
    import time

    import backtest_store
    import markets
    import readable_days
    import simulator_rounds as S

    import console_log

    say = console_log.job("backtest")
    cid = c["id"]
    kept = [
        (s["id"], s["name"], os.path.join(rule_dir(cid, s["id"]), "live.js"))
        for s in (c.get("setups") or {}).values()
        if not s.get("retired")
        and os.path.exists(os.path.join(rule_dir(cid, s["id"]), "live.js"))
    ]
    say("%s: %d rules to run, reading the readable days", cid, len(kept))
    cfg = c["config"]["days"]
    today = S.TODAY()
    sealed = S.sealed_from(today, cfg["sealed_months"])
    by_coin = readable_days.pool(
        S.INDEX(),
        sorted(markets.COINS),
        pct=cfg["readable_pct"],
        before=sealed,
        weekends=cfg["weekends"],
    )
    by_coin = {
        k: v for k, v in by_coin.items() if v
    }  # a market with no readable day has nothing to run
    say("%s: %d markets with readable days before %s", cid, len(by_coin), sealed)
    state = {
        "state": "running",
        "started": int(time.time() * 1000),
        "done": 0,
        "of": len(kept) * len(by_coin),
        "sealed_from": sealed,
        "errors": [],
    }
    _write(backtest_path(cid), state)
    now = int(time.time() * 1000)
    trades = []
    for sid, name, module in kept:
        for coin, dates in sorted(by_coin.items()):
            spans = [{"coin": coin, **sp} for sp in spans_of(dates)]
            if spans:
                got = run(module, spans, daily=False, timeout=3600)
                state["errors"] += (got.get("errors") or [])[:2]
                for f in got.get("trades") or []:
                    f = dict(f, setup=name, rule=sid)
                    f["result"] = play(f, now)
                    trades.append(f)
            state["done"] += 1
            _write(backtest_path(cid), state)
            say("%s: %s %s done, %d trades so far", cid, name, coin, len(trades))
    imported = backtest_store.import_backtest_trades(
        shared.REVIEWS_DIR, trades[:50000], source="backtest", system=cid
    )
    five = readable_days.midnight(f"{int(today[:4]) - 5}{today[4:]}")
    state.update(
        state="done",
        ended=int(time.time() * 1000),
        trades=len(trades),
        imported=imported,
        setups={
            name: summary([t for t in trades if t["setup"] == name], five)
            for _, name, _ in kept
        },
    )
    _write(backtest_path(cid), state)
    return state


def start_backtest(c):
    """The backtest started in the background, once: the state as it stands."""
    cid = c["id"]
    with _LOCK:
        if cid in _RUNNING:
            return backtest_state(cid)
        if not any(r["state"] == "live" for r in rules(c)):
            return {"refused": "Keep one rule at least before the backtest."}
        _RUNNING.add(cid)
        _write(
            backtest_path(cid), {"state": "running", "done": 0, "of": 0, "errors": []}
        )

    def go():
        try:
            run_backtest(c)
        except Exception as e:  # noqa: BLE001 - a failed run says so on the page, never takes the server down
            import console_log

            console_log.job("backtest")("%s: the backtest failed: %s", cid, e)
            _write(backtest_path(cid), {"state": "failed", "error": str(e)[:300]})
        finally:
            with _LOCK:
                _RUNNING.discard(cid)

    threading.Thread(target=go, name=f"backtest-{cid}", daemon=True).start()
    return backtest_state(cid)
