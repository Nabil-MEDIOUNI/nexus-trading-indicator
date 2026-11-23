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
    r"child_process|\bfs\b|\bnet\b|\bhttp|\bprocess\b|\beval\b|\bFunction\b|\bimport\b|__dirname|globalThis|\bfetch\b"
    r"|sqlite|getBuiltinModule|\bconstructor\b|\bmodule\.(?!exports\b)"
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
    # Windows refuses a replace while another reader holds the file (the page reading backtest.json as the run writes it:
    # "Access is denied", the backtest died, 2026-11-23): tried again for up to two seconds
    import time

    for i in range(40):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if i == 39:
                raise
            time.sleep(0.05)


def rule_of(cid, sid):
    """A rule's record: {state: none | draft | live, says, check, version, draft_says, draft_check, note}."""
    return _read(os.path.join(rule_dir(cid, sid), "rule.json"), {}) or {}


def rule_key(cid, sid):
    """A kept rule's key on every page: the setup, how often it was reworked and its version. A rework resets the
    version, so the rework count keeps a new rule apart from the faded one it replaces."""
    r = rule_of(cid, sid)
    return f"{sid}r{r.get('reworked') or 0}v{r.get('version') or 0}"


FADE_TRADES = 30  # a setup fades when its last 30 forward trades average 0 R or less (docs/simulator.md, After graduation)


def forward(cid, name, since=0):
    """A setup's forward test: its live trades that ended since its rule was kept, {n, avg_R, fading} over the last
    FADE_TRADES (a reworked setup's new rule never carries the old one's losers)."""
    import backtest_store

    rs = [
        x
        for x in backtest_store.backtest_trades(shared.REVIEWS_DIR)
        if x.get("source") == "live"
        and x.get("system") == cid
        and x.get("setup") == name
        and x["orderAt"] >= since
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
                "forward": forward(c["id"], s["name"], r.get("kept_at") or 0),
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
        return None, "Claude's code is not complete."
    reqs = re.findall(r"require\s*\(([^)]*)\)", code)
    if any(r.strip() != "KIT" for r in reqs) or len(
        re.findall(r"\brequire\b", code)
    ) != len(reqs):
        return None, "Claude's code reads something a rule may not read."
    if FORBIDDEN.search(code):
        return None, "The rule reaches for a file, a process or the network."
    return code.replace("require(KIT)", "require(" + json.dumps(KIT) + ")"), None


def fenced(reads=()):
    """The node command the rule tools run under (tools/rule-run.js, tools/detect-live.js): node's permission model lets
    them read only the Cockpit's code, the Kraken history and the folders given, and never write a file. They never load a
    rule: each rule runs in its own child (tools/rule-host.js, rule-child.js) with its candles as plain data, frozen
    built ins and a lock (the reviews of 2026-11-23: in one process a rule reached the open history and the checks)."""
    import data_home

    hist = os.environ.get("NEXUS_KRAKEN_DB") or data_home.history_db()
    return [
        "node",
        "--no-warnings",
        "--permission",
        "--allow-child-process",  # the rule's own fenced process, started by tools/rule-host.js
        f"--allow-fs-read={os.path.join(COCKPIT, 'engine')}{os.sep}*",
        f"--allow-fs-read={os.path.join(COCKPIT, 'tools')}{os.sep}*",
        f"--allow-fs-read={hist}*",
        *[f"--allow-fs-read={r}" for r in reads],
    ]


def run(module, spans, daily=True, timeout=600, sample=0):
    """tools/rule-run.js on the spans, fenced: {trades, errors, differ}."""
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, "spans.json")
        with open(f, "w", encoding="utf-8") as h:
            json.dump(spans, h)
        mod = os.path.abspath(module)
        args = (
            fenced([f"{os.path.dirname(mod)}{os.sep}*", f"{d}{os.sep}*"])
            + [TOOL, mod, f]
            + (["--daily"] if daily else [])
            + (["--sample", str(sample)] if sample else [])
        )
        try:
            p = subprocess.run(
                args, capture_output=True, text=True, timeout=timeout, cwd=COCKPIT
            )
        except subprocess.TimeoutExpired:
            return {
                "trades": [],
                "errors": [f"the rule ran longer than {timeout} seconds"],
                "differ": [],
                "timeout": True,
            }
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
    # with no trade of his for this setup the rule still runs, on the simulation's own days (5 at most), so a rule that
    # stops with an error or peeks ahead shows before it is kept
    days = (
        day_spans(mine)
        if mine
        else day_spans(
            [
                {"coin": r["coin"], "date": r["date"]}
                for r in list(c["rounds"].values())[:5]
            ]
        )
    )
    if not days:
        return {"found": 0, "of": 0, "extra": 0, "lookahead": False, "errors": []}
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
    import hashlib
    import uuid

    d = rule_dir(c["id"], sid)
    mine = os.path.join(
        d, f"draft-{uuid.uuid4().hex[:8]}.js"
    )  # two drafts at once never write one file
    _write(mine, code, text=True)
    result = check(c, sid, mine)
    with _LOCK:
        if c["id"] in _RUNNING:
            os.remove(mine)
            return {"refused": BUSY}
        os.replace(mine, os.path.join(d, "draft.js"))
        r = rule_of(c["id"], sid)
        r.update(
            draft_says=says or ["Claude said nothing of its conditions."],
            draft_check=result,
            draft_hash=hashlib.sha256(code.encode("utf-8")).hexdigest(),
            note=note,
        )
        _write(os.path.join(d, "rule.json"), r)
    return {"says": r["draft_says"], "check": result}


BUSY = "The backtest is running. Wait for it to end, then change the rules."


def discard(c, sid):
    """His word: the draft is dropped, the kept rule stays as it was."""
    d = rule_dir(c["id"], sid)
    with _LOCK:
        r = rule_of(c["id"], sid)
        for k in ("draft_says", "draft_check", "draft_hash", "note"):
            r.pop(k, None)
        _write(os.path.join(d, "rule.json"), r)
        if os.path.exists(os.path.join(d, "draft.js")):
            os.remove(os.path.join(d, "draft.js"))


def keep(c, sid):
    """His word: the draft becomes the rule the system runs, and the system's setups file lists it for the detector."""
    d = rule_dir(c["id"], sid)
    with _LOCK:
        r = rule_of(c["id"], sid)
        if not r.get("draft_says") or not os.path.exists(os.path.join(d, "draft.js")):
            return {
                "refused": "There is no draft to keep. Let Claude write the rule first."
            }
        if c["id"] in _RUNNING:
            return {"refused": BUSY}
        if (r.get("draft_check") or {}).get("errors"):
            return {
                "refused": "This draft stops with an error on your days. Let Claude write it again."
            }
        import hashlib

        with open(os.path.join(d, "draft.js"), encoding="utf-8") as f:
            code_now = f.read()
        if (
            r.get("draft_hash")
            and hashlib.sha256(code_now.encode("utf-8")).hexdigest() != r["draft_hash"]
        ):
            return {
                "refused": "The draft changed while you read it. Read it again, then keep it."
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
        r.pop("draft_hash", None)
        _write(os.path.join(d, "rule.json"), r)
        os.remove(os.path.join(d, "draft.js"))
        import simulator_courses

        setups_file(
            simulator_courses.course(c["id"]) or c
        )  # as it stands now: a rework in another tab is respected
    return {"kept": r["version"]}


def rework(c, sid):
    """His word: the setup goes back to the Simulator. Its rule stops running (the code is kept as retired-v<n>.js) and the
    system's setups file lists it no more. The simulation reopens (the course.reopened event, written by the route)."""
    d = rule_dir(c["id"], sid)
    with _LOCK:
        if c["id"] in _RUNNING:
            return {"refused": BUSY}
        r = rule_of(c["id"], sid)
        for k in ("draft_says", "draft_check", "draft_hash", "note"):
            r.pop(k, None)  # a draft of the old words is never kept after the rework
        if os.path.exists(os.path.join(d, "draft.js")):
            os.remove(os.path.join(d, "draft.js"))
        live = os.path.join(d, "live.js")
        if os.path.exists(live):
            os.replace(live, os.path.join(d, f"retired-v{r.get('version') or 0}.js"))
        r.update(
            version=0, reworked=(r.get("reworked") or 0) + 1, was=r.get("says") or []
        )
        r.pop("says", None)
        r.pop("check", None)
        _write(os.path.join(d, "rule.json"), r)
        setups_file(
            c, running=False
        )  # the whole system leaves its pages until it graduates again
    return {}


def setups_file(c, running=None):
    """cockpit/data/systems/<system>/setups.json: every kept rule in the detector's format, while the simulation is a
    system. Reworked (back in the Simulator) or archived, the file is empty: no rule of it runs live where no page shows
    it (a review, 2026-11-23)."""
    out = []
    if running is None:
        running = c.get("status") == "graduated"
    for s in (c.get("setups") or {}).values() if running else []:
        live = os.path.join(rule_dir(c["id"], s["id"]), "live.js")
        if s.get("retired") or not os.path.exists(live):
            continue
        out.append(
            {
                "key": rule_key(c["id"], s["id"]),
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
    """Where the backtest stands. A run this server does not hold (it restarted during the run) reads as stopped."""
    st = _read(backtest_path(cid), {"state": "none"}) or {"state": "none"}
    if st.get("state") == "running" and cid not in _RUNNING:
        st = dict(st, state="failed", error="The server restarted during the backtest.")
    return st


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


def play(f, now, tick=None):
    """A rule's trade played by the server's one strict player on the stored minutes, with the coin's tick as the forward
    test reads it (30 days of minutes before the order): its result, "no trade" when the fill was already past its stop or
    target, or None while unknown. Most trades end within hours: the minutes are read a day first, then wider, only while
    it runs on, up to now (no time exit)."""
    import backtest_store
    import simulator_blind as B

    for days in (1, 7, PLAY_DAYS, 3650):
        end = min(now, f["orderAt"] + days * 86400000)
        got = backtest_store.outcome_from_minutes(
            f, B.minutes(f["coin"], f["orderAt"], end), now, tick=tick
        )
        if got and got.get("exit") in ("stop", "target"):
            return {"exit": got["exit"], "R": got["R"], "at": got["at"]}
        if got and got.get("exit") == "no trade":
            return "no trade"
        if end >= now:
            break
    return None


def tick_of(coin, at, cache):
    """The coin's tick for a trade at `at`: the smallest price step of its 1m candles over the 30 days before, as the
    forward test reads it (backtest_store.coin_tick), kept per coin and month of the run."""
    import position_result
    import simulator_blind as B

    key = (coin, at // (30 * 86400000))
    if key not in cache:
        rows = B.minutes(coin, at - 30 * 86400000, at)
        cache[key] = position_result.tick_of_rows(rows) or None
    return cache[key]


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
    import shutil

    run_dir = os.path.join(root(), cid, "backtest-run")
    shutil.rmtree(run_dir, ignore_errors=True)
    os.makedirs(run_dir, exist_ok=True)
    kept = []
    for s in (c.get("setups") or {}).values():
        live = os.path.join(rule_dir(cid, s["id"]), "live.js")
        if s.get("retired") or not os.path.exists(live):
            continue
        copy = os.path.join(
            run_dir, f"{s['id']}.js"
        )  # the run holds its own copy: a keep later never mixes versions
        shutil.copyfile(live, copy)
        kept.append((s["id"], s["name"], copy))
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
    trades, ticks, no_trade = [], {}, 0
    for sid, name, module in kept:
        for coin, dates in sorted(by_coin.items()):
            spans = [{"coin": coin, **sp} for sp in spans_of(dates)]
            if spans:
                got = run(module, spans, daily=False, timeout=3600, sample=50)
                if got.get(
                    "timeout"
                ):  # a rule that hangs ends the backtest at once, never an hour a market
                    raise RuntimeError(f"{name} ran longer than an hour on {coin}")
                if got.get("errors"):
                    state["errors"] += got["errors"][:2]
                    if coin not in state.setdefault(
                        "error_markets", []
                    ):  # a market once, however many rules failed
                        state["error_markets"].append(coin)
                if got.get("differ"):
                    state["lookahead"] = True
                for f in got.get("trades") or []:
                    # its own id: two rules or two systems firing at one close never share a row
                    f = dict(
                        f, setup=name, rule=sid, id=f"sys|{cid}|{sid}|{coin}|{f['key']}"
                    )
                    f["facts"] = (f.get("facts") or [])[
                        :3
                    ]  # a backtest of every market is held in memory: its words kept short
                    res = play(f, now, tick_of(coin, f["orderAt"], ticks))
                    if res == "no trade":
                        no_trade += 1  # filled past its stop or target: no trade, as the forward test counts it
                        continue
                    f["result"] = res
                    trades.append(f)
            state["done"] += 1
            _write(backtest_path(cid), state)
            say("%s: %s %s done, %d trades so far", cid, name, coin, len(trades))
    # the Backtest page holds 50000 trades at most: the latest are listed, the numbers below count them all
    # a rule that reads after its moment lists no trade: its numbers are not honest (its old rows are cleared too)
    listed = (
        []
        if state.get("lookahead")
        else sorted(trades, key=lambda x: x["orderAt"])[-50000:]
    )
    imported = backtest_store.import_backtest_trades(
        shared.REVIEWS_DIR, listed, source="backtest", system=cid
    )
    five = readable_days.midnight(f"{int(today[:4]) - 5}{today[4:]}")
    state.update(
        state="done",
        ended=int(time.time() * 1000),
        trades=len(trades),
        listed=len(listed),
        no_trade=no_trade,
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
            _write(
                backtest_path(cid),
                {
                    "state": "failed",
                    "error": "It stopped on an error. The server's log says which.",
                },
            )
        finally:
            with _LOCK:
                _RUNNING.discard(cid)

    threading.Thread(target=go, name=f"backtest-{cid}", daemon=True).start()
    return backtest_state(cid)
