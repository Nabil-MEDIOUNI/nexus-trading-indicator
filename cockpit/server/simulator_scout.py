"""The scout on history (docs/simulator-design.md, The backtest, step by step. the old plan (git 118643b9^), phase 8).

A locked setup's latest version on every day of the simulation's markets before the exam's 12 months, one reader and the
strict player (tools/scout.js), in a pool with a memory floor (tools/pool.js). Before it runs his bar for what it must show
is written and the history's stamp recorded: each market's minute count before the exam and the exam's first date. A run
is kept under the setup's fingerprint and that stamp, one file a market, shared by every simulation: the same locked setup
on the same history is never computed twice, and a run stopped half way picks up where it was. The report: trades, win
rate, average R with its range, trades a year, the longest run of losses, by year, by market and by window, his own days
apart, "too few" where a cell has fewer than 20 trades. Against chance: the share of random sets whose average R is at or
above the setup's. A report of a version older than the setup's latest says so.

The events are folded by `fold`, the page's part is `view` (added to How you trade's), the routes are `route`."""

import hashlib
import json
import math
import os
import sqlite3
import subprocess
import threading

import data_home
import node_path
import readable_days
import simulator_check as X
import simulator_conditions as K
import simulator_courses as C
import simulator_how as H
import simulator_rounds as S

HERE = os.path.dirname(os.path.abspath(__file__))
RUN = os.path.join(HERE, "..", "tools", "scout-run.js")
EVENTS = (
    "scout.bar",  # his bar for the backtest, before its first number
    "scout.asked",  # his request for a backtest of a version on a stamp, written when it starts
)
# a cell with fewer trades shows "too few", never a number. A test on the short made up history sets fewer
TOO_FEW = int(os.environ.get("NEXUS_SCOUT_TOO_FEW") or 20)
SETS = 1000
BUDGET = 60000  # ms a market for the baseline's sets
Z = 1.96

# ---------------------------------------------------------------- the fold


def _blank(c):
    X._blank(c)
    c.setdefault("scout_bars", {})
    c.setdefault("scout_runs", {})
    return c


def fold(c, e):
    _blank(c)
    t, d = e["type"], e["data"]
    if c["status"] != "locked":
        return c
    if t == "scout.bar":
        s, avg, win = d.get("setup"), d.get("avg_r"), d.get("win_rate")
        if s in c["setups"] and _num(avg, -10, 10) and _num(win, 0, 100):
            c["scout_bars"].setdefault(s, []).append(
                {"avg_r": avg, "win_rate": win, "at": e["berlin"]}
            )
    elif t == "scout.asked":
        s = d.get("setup")
        if s in c["setups"] and isinstance(d.get("run"), str):
            c["scout_runs"][s] = {**d, "at": e["berlin"]}
            c.setdefault("scout_asked_all", {}).setdefault(s, []).append(
                d.get("fingerprint")
            )  # every run asked: tries
    return c


def _num(v, lo, hi):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi


# ---------------------------------------------------------------- the run's place and its stamp


def home():
    """Where the runs are kept: beside the simulations' data, one folder a run, shared by every simulation."""
    return os.path.join(C.shared.JOURNAL_DIR, "scout")


def history_path():
    return data_home.history_db()  # NEXUS_KRAKEN_DB moves it


def span(c, locked_on):
    """Each market of the simulation with readable days, from its first one to the exam's first date: {coin: (from, to)}.
    The exam's dates are written when the scout is locked (locked_on, its Berlin date), so they never move with today and
    a run stopped one day is picked up the next."""
    cfg = c["config"]
    before = S.sealed_from(locked_on, cfg["days"]["sealed_months"])
    pool = readable_days.pool(
        S.INDEX(),
        sorted(K.markets.COINS),
        pct=cfg["days"]["readable_pct"],
        before=before,
        weekends=True,
    )
    return {
        coin: (readable_days.midnight(d[0]), readable_days.midnight(before))
        for coin, d in pool.items()
        if d
    }, before


def stamp(sp, before):
    """The history's stamp: each market's minute count over its span, and the exam's first date. A gap the keeper fills
    later makes a new stamp, so a run on newer data is a different run."""
    db = sqlite3.connect(f"file:{history_path()}?mode=ro", uri=True)
    try:
        counts = {
            coin: db.execute(
                "SELECT COUNT(*) FROM m1 WHERE pair=? AND t>=? AND t<?", (coin, a, z)
            ).fetchone()[0]
            for coin, (a, z) in sorted(sp.items())
        }
    finally:
        db.close()
    return {"minutes": counts, "exam_from": before}


def backtest_part():
    """The part a frozen setup's backtest reads (PLAN.md Chapter 2): Check. A test server, whose split is all Study,
    names none (NEXUS_BACKTEST_PART empty). Any other value is refused: a backtest never reads Study or the Exam."""
    got = os.environ.get("NEXUS_BACKTEST_PART", "check")
    if got not in ("check", ""):
        raise C.Problem(
            500,
            "backtest-part",
            "The backtest's part is wrong",
            f"NEXUS_BACKTEST_PART is {got!r}: a backtest reads Check, or no part on a test server.",
        )
    return got or None


def run_id(fp, st):
    return hashlib.sha256((fp + json.dumps(st, sort_keys=True)).encode()).hexdigest()[
        :16
    ]


def seed_of(rid):
    return int(rid[:8], 16)


# ---------------------------------------------------------------- the job
_jobs = {}  # run id -> { state: running | stopped | failed, done, of, proc }
_lock = threading.Lock()


# the longest a trade of each style may stay open, for the purging step (PLAN.md Chapter 2, its style table): until the
# day's last window for scalping and day trading, several days for swing. The code has none, so these are assumed
# (DECISIONS.md 2026-11-25)
HOLD = {"scalp": 86400000, "day": 86400000, "swing": 7 * 86400000}


def hold_of(c):
    return HOLD.get(
        ((c.get("config") or {}).get("goal") or {}).get("style"), HOLD["day"]
    )


def _start(rid, setup, sp, hold=None):
    out = os.path.join(home(), rid)
    job = {
        "setup": setup,
        "markets": [
            {"coin": k, "from": a, "to": z} for k, (a, z) in sorted(sp.items())
        ],
        "sets": SETS,
        # the backtest of a frozen setup reads Check only (PLAN.md Chapter 2): its trades form and close in Check weeks. A
        # test server's split is all Study, so it names no part (NEXUS_BACKTEST_PART empty) to test the scout as before
        "part": backtest_part(),
        "hold": hold,
        "seed": seed_of(rid),
        "budget": BUDGET,
        "out": out,
    }
    if os.environ.get("NEXUS_SCOUT_FLOOR"):
        job["floor"] = int(os.environ["NEXUS_SCOUT_FLOOR"])
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "job.json"), "w", encoding="utf-8") as f:
        json.dump({k: v for k, v in job.items() if k != "out"}, f)
    p = subprocess.Popen(
        [node_path.node(), "--no-warnings", RUN],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        # its own session: on macOS and Linux kill_tree kills the run's group, and the server must never be in it.
        # Windows ignores it
        start_new_session=True,
    )
    with _lock:
        _jobs[rid] = {
            "state": "running",
            "done": len(_files(out)),
            "of": len(sp),
            "proc": p,
        }
    threading.Thread(
        target=_follow, args=(rid, p, json.dumps(job)), daemon=True, name=f"scout-{rid}"
    ).start()


def _follow(rid, p, job):
    try:
        p.stdin.write(job)
        p.stdin.close()
        for line in p.stdout:
            try:
                x = json.loads(line)
            except ValueError:
                continue
            with _lock:
                if rid in _jobs:
                    _jobs[rid]["done"] = x.get("done", _jobs[rid]["done"])
        p.wait()
        with _lock:
            j = _jobs.get(rid) or {}
            if j.get("state") == "stopped":
                return
            if p.returncode != 0:
                _jobs[rid] = {
                    "state": "failed",
                    "detail": (p.stderr.read() or "")[-300:],
                }
                return
            _jobs.pop(rid, None)
            finish(os.path.join(home(), rid))
    except Exception as e:  # noqa: BLE001 - the job says it failed, the page offers it again
        with _lock:
            _jobs[rid] = {"state": "failed", "detail": str(e)[:300]}


def finish(out):
    """A run is done once every market has its file: a market lost to an error leaves it to be picked up again."""
    if not any(f.endswith(".error.json") for f in os.listdir(out)):
        with open(os.path.join(out, "done"), "w", encoding="utf-8") as f:
            f.write("1")


def _files(out):
    return (
        [
            f
            for f in os.listdir(out)
            if f.endswith(".json") and f != "job.json" and not f.endswith(".error.json")
        ]
        if os.path.isdir(out)
        else []
    )


def stop(rid):
    with _lock:
        j = _jobs.get(rid)
        if not j or j.get("state") != "running":
            return False
        j["state"] = "stopped"
        p = j.get("proc")
    if p:
        kill_tree(p.pid)
    return True


def kill_tree(pid):
    """The run and every worker it started: on Windows a killed parent leaves its children reading on."""
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True)
    else:
        kill_group(pid)


def kill_group(pid):
    """macOS and Linux: the run's own group. A process in the server's group is killed alone, never the group."""
    try:
        g = os.getpgid(pid)
        if g == os.getpgrp():
            os.kill(pid, 9)
        else:
            os.killpg(g, 9)
    except OSError:
        pass


def alive(pid):
    """A process of that id runs now."""
    if os.name == "nt":
        out = subprocess.run(
            ["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True
        ).stdout
        return str(pid) in out
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


# ---------------------------------------------------------------- the report


def _avg_range(rs):
    n = len(rs)
    if n < 2:
        return None
    m = sum(rs) / n
    sd = math.sqrt(sum((x - m) ** 2 for x in rs) / (n - 1))
    return [round(m - Z * sd / math.sqrt(n), 2), round(m + Z * sd / math.sqrt(n), 2)]


def numbers(trades, years):
    """The numbers of a set of trades that ended: too few under 20, never a number then."""
    ended = [t for t in trades if t["exit"] in ("stop", "target")]
    n = len(ended)
    if n < TOO_FEW:
        return {"n": n, "too_few": True}
    rs = [t["R"] for t in ended]
    wins = len([r for r in rs if r > 0])
    run = worst = 0
    for t in sorted(ended, key=lambda x: x["filled"]):
        run = run + 1 if t["R"] <= 0 else 0
        worst = max(worst, run)
    return {
        "n": n,
        "too_few": False,
        "win_rate": round(100 * wins / n, 1),
        "win_range": X.wilson(wins, n),
        "avg_r": round(sum(rs) / n, 3),
        "avg_range": _avg_range(rs),
        "a_year": round(n / years, 1) if years else None,
        "losses_in_a_row": worst,
    }


_REPORTS = {}  # (run, his days, the files' times and sizes) -> its report: read again only when a file changed


def report(c, sid, rid, version):
    """The run's report from its market files, or None while it has none. Kept until a file of the run changes."""
    out = os.path.join(home(), rid)
    files = _files(out)
    if not files:
        return None
    mine_now = sorted(
        (r["coin"], r["date"])
        for r in (c.get("rounds") or {}).values()
        if r.get("status") == "done"
    )
    seen = tuple(
        sorted(
            (
                f,
                os.path.getmtime(os.path.join(out, f)),
                os.path.getsize(os.path.join(out, f)),
            )
            for f in os.listdir(out)
        )
    )
    key = (rid, version, tuple(mine_now), seen)
    if key in _REPORTS:
        return dict(_REPORTS[key])
    got = _report(c, out, files, rid, version)
    _REPORTS.clear()  # one at a time: the newest asked
    _REPORTS[key] = got
    return dict(got)


def young_markets(markets):
    """The markets with under 12 months of history before the Exam: in no gate (PLAN.md Chapter 2)."""
    import history_split
    import markets as M

    exam_from = history_split.exam_dates()[0]
    y, m, d = (int(x) for x in exam_from.split("-"))
    cut = f"{y - 1:04d}-{m:02d}-{d:02d}"
    since = {x["coin"]: x.get("since") for x in M.MARKETS}
    return {k for k in markets if (since.get(k) or "") > cut}


def purged_of(markets):
    """How many windows the purging step dropped, of how many: a swing simulation is warned past 1 in 5."""
    dropped = sum(int(m.get("purged") or 0) for m in markets.values())
    of = dropped + sum(len(m.get("trades") or []) for m in markets.values())
    return {"dropped": dropped, "of": of, "share": round(dropped / of, 3) if of else 0}


def _report(c, out, files, rid, version):
    markets, lost, trades, days = {}, [], [], 0
    sums, counts, done = None, None, SETS
    for f in sorted(files):
        with open(os.path.join(out, f), encoding="utf-8") as fh:
            m = json.load(fh)
        markets[m["coin"]] = m
        days += m["days"]
        for t in m["trades"]:
            trades.append({**t, "market": m["coin"]})
        st = m["sets"]
        done = min(done, st["done"]) if st["done"] else done
        if st["done"]:
            sums = (
                st["sums"][:done]
                if sums is None
                else [a + b for a, b in zip(sums[:done], st["sums"][:done])]
            )
            counts = (
                st["counts"][:done]
                if counts is None
                else [a + b for a, b in zip(counts[:done], st["counts"][:done])]
            )
    for f in os.listdir(out):
        if f.endswith(".error.json"):
            with open(os.path.join(out, f), encoding="utf-8") as fh:
                e = json.load(fh)
            if e["coin"] not in markets:
                lost.append({"market": e["coin"], "error": e["error"][:200]})
    # trades a year: each cell over its own years. The whole setup, a window and his days over the span (the longest
    # market's days), a market over its own days, a year over the days of that year
    span_years = max((m["days"] for m in markets.values()), default=0) / 365
    by_year_days = {}
    for m in markets.values():
        for y, n in (m.get("daysByYear") or {}).items():
            by_year_days[str(y)] = max(by_year_days.get(str(y), 0), n)
    years_of = {
        "market": lambda k: markets[k]["days"] / 365,
        "year": lambda k: by_year_days.get(k, 365) / 365,
        "window": lambda k: span_years,
    }
    # PLAN.md Chapter 2: a thin window, or a market with under 12 months of history before the Exam year, counts in no
    # gate. They are shown, never mixed into the numbers a gate reads
    young = young_markets(markets)
    all_trades, trades = (
        trades,
        [t for t in trades if not t.get("thin") and t["market"] not in young],
    )
    whole = numbers(trades, span_years)

    def group(key):
        return {
            k: numbers([t for t in trades if str(t[key]) == k], years_of[key](k))
            for k in sorted({str(t[key]) for t in trades})
        }

    # his own days as Berlin day spans a market: a trade is his when it formed inside one (a range check, never a date
    # worked out a trade: 50,000 trades are read inside their budget)
    spans = {}
    for r in (c.get("rounds") or {}).values():
        if r.get("status") == "done":
            a = readable_days.midnight(r["date"])
            spans.setdefault(r["coin"], []).append(
                (a, readable_days.midnight(readable_days.next_date(r["date"])))
            )
    his = [
        t
        for t in trades
        if any(a <= t["formed"] < z for a, z in spans.get(t["market"], ()))
    ]
    chance = None
    if sums and not whole.get("too_few"):
        avgs = [s / n for s, n in zip(sums, counts) if n]
        chance = {
            "sets": len(avgs),
            "share": round(
                100 * len([a for a in avgs if a >= whole["avg_r"]]) / len(avgs), 1
            )
            if avgs
            else None,
        }
    ended = sorted(
        (t for t in trades if t["exit"] in ("stop", "target")),
        key=lambda t: -t["filled"],
    )
    return {
        "run": rid,
        "version": version,
        "markets": len(markets),
        "of": None,
        "lost": lost,
        "whole": whole,
        "by_year": group("year"),
        "by_market": {  # every market shown, a young one too: its own numbers, never in the whole
            k: numbers(
                [t for t in all_trades if t["market"] == k and not t.get("thin")],
                years_of["market"](k),
            )
            for k in sorted({t["market"] for t in all_trades})
        },
        "by_window": group("window"),
        "his_days": numbers(his, span_years),
        "thin": len([t for t in all_trades if t.get("thin")]),
        # markets added after the freeze (PLAN.md Chapter 2): their windows are marked
        "added_later": sorted((c.get("added_later") or {}).keys()),
        "young": sorted(young),
        "purged": purged_of(markets),
        "chance": chance,
        "days": days,
        "newest": [
            {k: t[k] for k in ("market", "formed", "side", "exit", "R", "window")}
            for t in ended[:50]
        ],
        "trades": len(ended),
    }


# ---------------------------------------------------------------- what the page is given


def view(c, v):
    _blank(c)
    for s in v["setups"]:
        if s["status"] != "named" or not s.get("check") or not s["check"]["locks"]:
            continue
        sid = s["id"]
        bars = c["scout_bars"].get(sid) or []
        asked = c["scout_runs"].get(sid)
        latest = s["check"]["locks"][-1]["version"]
        b = {
            "bar": bars[-1] if bars else None,
            "bars_earlier": bars[:-1],
            "latest": latest,
            "run": None,
        }
        if asked:
            rid = asked["run"]
            with _lock:
                job = {k: v_ for k, v_ in (_jobs.get(rid) or {}).items() if k != "proc"}
            out = os.path.join(home(), rid)
            complete = os.path.exists(os.path.join(out, "done"))
            state = job.get("state") or ("done" if complete else "stopped")
            rep = report(c, sid, rid, asked["version"]) if bars else None
            if rep:
                rep["of"] = len(asked["stamp"]["minutes"])
            b["run"] = {
                "state": state,
                "done": job.get("done", len(_files(out))),
                "of": len(asked["stamp"]["minutes"]),
                "detail": job.get("detail"),
                "version": asked["version"],
                "at": asked["at"],
                "exam_from": asked["stamp"]["exam_from"],
                "report": rep,
                "out_of_date": asked["version"] != latest,
                "bar": asked.get("bar"),
            }
        s["backtest"] = b
    return v


# ---------------------------------------------------------------- the routes


def route(method, cid, rest, headers, read_body):
    """/setups/<id>/backtest (start, or pick up), /setups/<id>/backtest/stop, /setups/<id>/backtest/bar {avg_r, win_rate}."""
    key = C._need_key(headers)
    body = C._body(read_body)
    c = _blank(C.course(cid))
    if c["status"] != "locked":
        raise C._not_playing("runs a backtest")
    if (
        method != "POST"
        or len(rest) not in (3, 4)
        or rest[0] != "setups"
        or rest[1] not in c["setups"]
    ):
        raise C.Problem(404, "not-found", "Not found", "No such address in the API.")
    sid, more = rest[1], rest[3] if len(rest) == 4 else None
    lk = next((y for y in X.locked(c) if y["setup"] == sid), None)
    if not lk:
        raise C.Problem(
            409, "setup-not-locked", "Not locked", "Only a locked setup is backtested."
        )
    if more == "bar":
        avg, win = body.get("avg_r"), body.get("win_rate")
        if not _num(avg, -10, 10) or not _num(win, 0, 100):
            H._bad(
                "/avg_r",
                "the average R it must show, -10 to 10, and the win rate in percent, 0 to 100",
            )
        with C.LOG.hold(cid):
            H._write_once(
                cid, key, "scout.bar", {"setup": sid, "avg_r": avg, "win_rate": win}
            )
            return 200, {}, H.view(_blank(C.course(cid)))
    if more == "stop":
        asked = c["scout_runs"].get(sid)
        if not asked or not stop(asked["run"]):
            raise C.Problem(
                409, "not-running", "Not running", "No backtest of this setup runs now."
            )
        return 200, {}, H.view(_blank(C.course(cid)))
    if more is not None:
        raise C.Problem(404, "not-found", "Not found", "No such address in the API.")
    if not c["scout_bars"].get(sid):
        raise C.Problem(
            409,
            "bar-first",
            "Your bar first",
            "Write what the backtest must show before it runs.",
        )
    with C.LOG.hold(cid):
        if C.LOG.key_used(cid, key):
            return 200, {"Idempotent-Replayed": "true"}, H.view(_blank(C.course(cid)))
    at = ((c.get("locks") or {}).get(sid) or [{}])[-1].get("at") or ""
    sp, before = span(c, at[:10] or S.TODAY())
    if not sp:
        raise C.Problem(
            409,
            "no-history",
            "No history to run on",
            "No market has readable days before the exam's months.",
        )
    st = stamp(sp, before)
    # the part it reads and the split it was cut by are in its stamp: a run made before the split, or on another split,
    # is never served as this one (the review of Chapter 2, H1)
    import history_split

    st["part"] = backtest_part()
    st["split"] = history_split.file_hash()
    st["hold"] = hold_of(c)
    rid = run_id(lk["fingerprint"], st)
    pidfile = os.path.join(home(), rid, "run.pid")
    with _lock:
        running = (_jobs.get(rid) or {}).get("state") == "running"
        if not running and os.path.exists(pidfile):
            try:
                running = alive(
                    int(open(pidfile, encoding="utf-8").read().strip() or 0)
                )
            except ValueError:
                running = False
        if running:
            raise C.Problem(
                409, "backtest-running", "It runs", "Wait for it to end, or stop it."
            )
        if not os.path.exists(os.path.join(home(), rid, "done")):
            _jobs[rid] = {
                "state": "running",
                "done": 0,
                "of": len(sp),
            }  # held now: a second start finds it running
    with C.LOG.hold(cid):
        C._write(
            cid,
            key,
            "scout.asked",
            {
                "setup": sid,
                "version": lk["version"],
                "fingerprint": lk["fingerprint"],
                "stamp": st,
                "run": rid,
                "bar": c["scout_bars"][sid][
                    -1
                ],  # the bar it runs under: a later bar is for a later run
            },
        )
    # the same locked setup on the same history is never computed twice
    if not os.path.exists(os.path.join(home(), rid, "done")):
        _start(rid, lk["conditions"], sp, st["hold"])
    return 202, {}, H.view(_blank(C.course(cid)))
