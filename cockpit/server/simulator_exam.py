"""The exam (docs/simulator-design.md, Validation, in order: the exam's 12 months, and one exam ledger for the trader.
the old plan (git 118643b9^), phase 9).

The exam is the newest 12 months, kept back from everything else, taken once a version against the bar he wrote. Its two
dates are written at the lock, so they never move with today, and the days he watched live are left out. The ledger is
the trader's, one for every simulation, keyed by the conditions and never by a name: each setup carries its line of
descent (every version's conditions, and those of every setup merged into it), and an exam is refused when any of them
already spent months that overlap. So the same setup again, a later version, a rename, a merge and a second simulation of
the same conditions cannot take those months. A failed setup's next honest test is forward days.

The ledger file is `exam-ledger.json` beside the simulations. The route is `route` (/setups/<id>/exam), the page's part
`view`."""

import hashlib
import json
import os
import threading

import clock
import node_path
import readable_days
import simulator_courses as C
import simulator_how as H
import simulator_rounds as S
import simulator_scout as B

EVENTS = (
    "exam.asked",
)  # his request for the exam of a version: the ledger holds its months and result
_lock = (
    threading.RLock()
)  # reentrant: the view reads the jobs under it while a route holds it
_jobs = {}  # entry id -> { state, detail, proc }


# ---------------------------------------------------------------- the ledger


def path():
    return os.path.join(C.shared.JOURNAL_DIR, "exam-ledger.json")


def reset():
    """An empty ledger (the tests): the real one is never deleted."""
    with _lock:
        if os.path.exists(path()):
            os.remove(path())
        _jobs.clear()


def read():
    """The ledger. A missing one is rebuilt from the exams asked in every simulation's events, and a broken one is moved
    aside first and rebuilt the same way: a spent month is never freed by a lost file (the review of phase 9)."""
    try:
        with open(path(), encoding="utf-8") as f:
            got = json.load(f)
        if isinstance(got, dict) and isinstance(got.get("exams"), list):
            return got
        raise ValueError("not a ledger")
    except FileNotFoundError:
        pass
    except (OSError, ValueError):
        try:
            os.replace(
                path(), f"{path()}.broken-{int(clock.now_s())}"
            )  # kept, never overwritten
        except OSError:
            pass
    return _rebuild()


def _rebuild():
    """Every exam.asked event of every simulation as its ledger entry: its months, its keys. A result the lost file held
    is not known again, and its months stay spent."""
    out = []
    for cid in C.LOG.courses():
        c = C.course(cid)
        if not c:
            continue
        for e in C.LOG.read(cid)["events"]:
            if e.get("type") != "exam.asked":
                continue
            d = e.get("data") or {}
            sid, ver = d.get("setup"), d.get("version")
            locks = (c.get("locks") or {}).get(sid) or []
            lk = (
                locks[ver - 1]
                if isinstance(ver, int) and 0 < ver <= len(locks)
                else None
            )
            if not lk and not d.get("key"):
                continue
            locked_on = d.get("locked_on") or lk.get("at", "")[:10]
            a, z = (
                (d["from"], d["to"])
                if d.get("from")
                else window(
                    locked_on,
                    c["config"]["days"]["sealed_months"],
                    c["config"]["days"].get("watched_live_from"),
                )
            )
            out.append(
                {
                    "id": d.get("entry"),
                    "key": d.get("key") or key(lk["conditions"]),
                    "lineage": d.get("lineage") or lineage(c, sid),
                    "from": a,
                    "to": z,
                    "simulation": cid,
                    "setup": sid,
                    "version": ver,
                    "locked_on": locked_on,
                    "result": None,
                    "rebuilt": True,
                }
            )
    ledger = {"exams": out}
    if out:
        _write(ledger)
    return ledger


def _new_id():
    """The next exam's id: never one of the ledger's, never an old exam's folder (its trades would be read again)."""
    used = {x.get("id") for x in read()["exams"]}
    n = len(used) + 1
    while f"x{n}" in used or os.path.exists(
        os.path.join(C.shared.JOURNAL_DIR, "exam", f"x{n}")
    ):
        n += 1
    return f"x{n}"


def _write(ledger):
    tmp = path() + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(ledger, f, indent=1)
    os.replace(tmp, path())  # written whole: the ledger is never half a file


def key(conditions):
    """The ledger's key: the conditions alone, never a name or a simulation."""
    return hashlib.sha256(
        json.dumps(conditions, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()[:16]


def lineage(c, sid, seen=None):
    """Every version's conditions of the setup and of every setup merged into it, as keys."""
    seen = seen or set()
    if sid in seen:
        return []
    seen.add(sid)
    out = [key(x["conditions"]) for x in (c.get("locks") or {}).get(sid) or []]
    for other, s in (c.get("setups") or {}).items():
        if s.get("status") == "merged" and s.get("into") == sid:
            out += lineage(c, other, seen)
    return sorted(set(out))


def window(locked_on, months, watched_from):
    """The exam's two dates, cut where the days he watched live begin. The split's Exam (PLAN.md Chapter 2,
    docs/simulator/split.json) once it is over by today, the same for every setup whatever its lock's day: a window
    counted back from an older lock would cut through Study and Check weeks (the review of Chapter 2, H2). Otherwise, as
    before the split, `months` back from the lock's day to it (a test server's split holds its Exam in years to come)."""
    import history_split

    ef, et = history_split.exam_dates()
    if et <= S.TODAY():
        a, z = ef, et
    else:
        a, z = S.sealed_from(locked_on, months), locked_on
    if watched_from and watched_from < z:
        z = max(a, watched_from)
    return a, z


def spent(keys, a, z):
    """The ledger entry that already spent months overlapping [a, z) for any of these keys, or None."""
    keys = set(keys)
    for x in read()["exams"]:
        if keys & set(x["lineage"]) and x["from"] < z and a < x["to"]:
            return x
    return None


# ---------------------------------------------------------------- taking it


def _run(entry_id, setup, sp, bar, out):
    """The scout on the exam's months, then its numbers against his bar, written in the ledger."""
    job = {
        "setup": setup,
        "markets": [
            {"coin": k, "from": a, "to": z} for k, (a, z) in sorted(sp.items())
        ],
        "sets": 1,
        "seed": 1,
        "budget": 1000,
        "out": out,
    }
    import subprocess

    try:
        p = subprocess.run(
            [node_path.node(), "--no-warnings", B.RUN],
            input=json.dumps(job),
            capture_output=True,
            text=True,
            timeout=6 * 3600,
        )
        if p.returncode != 0:
            raise RuntimeError((p.stderr or "")[-300:])
        trades = []
        for f in B._files(out):
            with open(os.path.join(out, f), encoding="utf-8") as fh:
                trades += json.load(fh)["trades"]
        ended = [t for t in trades if t["exit"] in ("stop", "target")]
        n = len(ended)
        avg = round(sum(t["R"] for t in ended) / n, 3) if n else None
        win = round(100 * len([t for t in ended if t["R"] > 0]) / n, 1) if n else None
        passed = bool(n) and avg >= bar["avg_r"] and win >= bar["win_rate"]
        result = {"n": n, "avg_r": avg, "win_rate": win, "passed": passed, "bar": bar}
        with _lock:
            ledger = read()
            for x in ledger["exams"]:
                if x["id"] == entry_id:
                    x["result"] = result
            _write(ledger)
            _jobs.pop(entry_id, None)
    except Exception as e:  # noqa: BLE001 - the months stay spent: an exam is taken once, its failure is said
        with _lock:
            _jobs[entry_id] = {"state": "failed", "detail": str(e)[:300]}


def route(method, cid, rest, headers, read_body):
    """POST /setups/<id>/exam: the exam of the setup's latest locked version, once."""
    import simulator_check as X

    key_ = C._need_key(headers)
    C._body(read_body)
    c = B._blank(C.course(cid))
    if c["status"] != "locked":
        raise C._not_playing("takes an exam")
    sid = rest[1]
    lk = next((y for y in X.locked(c) if y["setup"] == sid), None)
    if not lk:
        raise C.Problem(
            409, "setup-not-locked", "Not locked", "Only a locked setup takes the exam."
        )
    with C.LOG.hold(cid):
        if C.LOG.key_used(cid, key_):
            return 200, {"Idempotent-Replayed": "true"}, H.view(B._blank(C.course(cid)))
    locked_on = ((c.get("locks") or {}).get(sid) or [{}])[-1].get("at", "")[:10]
    a, z = window(
        locked_on,
        c["config"]["days"]["sealed_months"],
        c["config"]["days"].get("watched_live_from"),
    )
    if (
        z <= a
    ):  # the days he watched live began before its months: nothing honest is left to test on
        raise C.Problem(
            409,
            "exam-no-months",
            "No exam months",
            "No exam months are left before the days you watched live.",
        )
    # an exam of this version cut off before its result (the server restarted): the same exam again, on the same months.
    # Nothing new is spent, its months were spent when it was first asked
    with _lock:
        cut_off = [
            x
            for x in read()["exams"]
            if x["setup"] == sid
            and x["simulation"] == cid
            and x.get("version") == lk["version"]
            and not x.get("result")
            and not x.get(
                "rebuilt"
            )  # a lost ledger's entry stays spent, never run again
            and (_jobs.get(x["id"]) or {}).get("state") != "running"
        ]
        if cut_off:
            entry = cut_off[-1]
            _jobs[entry["id"]] = {"state": "running"}
    if cut_off:
        _start(c, sid, entry, lk, _span_of(c, entry))
        return 202, {}, H.view(B._blank(C.course(cid)))
    keys = lineage(c, sid)
    was = spent(keys, a, z)
    if was:  # spent months first: whatever else is done, they cannot be taken again
        raise C.Problem(409, "exam-taken", "The exam's months are spent", _refused(was))
    asked = c["scout_runs"].get(sid)
    if (
        not asked
        or asked["version"] != lk["version"]
        or not os.path.exists(os.path.join(B.home(), asked["run"], "done"))
    ):
        raise C.Problem(
            409,
            "backtest-first",
            "The backtest first",
            "The exam comes once the backtest of this version is done.",
        )
    sp, _ = B.span(c, locked_on)
    sp = {coin: (readable_days.midnight(a), readable_days.midnight(z)) for coin in sp}
    with (
        C.LOG.hold(cid),
        _lock,
    ):  # the course first, as every route: the key, the months and both writes in one turn: a double click replays
        if C.LOG.key_used(cid, key_):
            return 200, {"Idempotent-Replayed": "true"}, H.view(B._blank(C.course(cid)))
        was = spent(keys, a, z)
        if was:
            raise C.Problem(
                409, "exam-taken", "The exam's months are spent", _refused(was)
            )
        entry = {
            "id": _new_id(),
            "key": key(lk["conditions"]),
            "lineage": keys,
            "from": a,
            "to": z,
            "simulation": cid,
            "setup": sid,
            "version": lk["version"],
            "locked_on": locked_on,
            "result": None,
        }
        ledger = read()
        ledger["exams"].append(entry)
        _write(
            ledger
        )  # written before it runs: the months are spent from now on, whatever happens
        _jobs[entry["id"]] = {"state": "running"}
        C._write(
            cid,
            key_,
            "exam.asked",
            {  # all a lost ledger needs to rebuild this entry
                "setup": sid,
                "version": lk["version"],
                "entry": entry["id"],
                "key": entry["key"],
                "lineage": entry["lineage"],
                "from": entry["from"],
                "to": entry["to"],
                "locked_on": entry["locked_on"],
            },
        )
    _start(c, sid, entry, lk, sp)
    return 202, {}, H.view(B._blank(C.course(cid)))


def _span_of(c, entry):
    """The markets and days of an exam already asked: its own months, on every market of the span its lock date gives."""
    sp, _ = B.span(c, entry["locked_on"])
    a, z = entry["from"], entry["to"]
    return {coin: (readable_days.midnight(a), readable_days.midnight(z)) for coin in sp}


def _start(c, sid, entry, lk, sp):
    """The exam's run in its own thread, judged by the bar its backtest ran under."""
    out = os.path.join(C.shared.JOURNAL_DIR, "exam", entry["id"])
    asked = c["scout_runs"].get(sid) or {}
    bar = (
        asked.get("bar") or c["scout_bars"][sid][-1]
    )  # the bar its backtest ran under, never one written after
    threading.Thread(
        target=_run,
        args=(entry["id"], lk["conditions"], sp, bar, out),
        daemon=True,
        name=f"exam-{entry['id']}",
    ).start()


def _refused(x):
    d = (
        readable_days.date_of(readable_days.midnight(x["locked_on"]) + 43200000)
        if x.get("locked_on")
        else ""
    )
    import datetime

    shown = (
        datetime.date.fromisoformat(d).strftime("%-d %b %Y")
        if os.name != "nt"
        else datetime.date.fromisoformat(d).strftime("%#d %b %Y")
    )
    return f"Its exam's months were spent by version {x['version']}, locked on {shown}."


# ---------------------------------------------------------------- what the page is given


def view(c, v):
    for s in v["setups"]:
        if s["status"] != "named" or not s.get("check") or not s["check"]["locks"]:
            continue
        sid = s["id"]
        locked_on = ((c.get("locks") or {}).get(sid) or [{}])[-1].get("at", "")[:10]
        if not locked_on:
            continue
        a, z = window(
            locked_on,
            c["config"]["days"]["sealed_months"],
            c["config"]["days"].get("watched_live_from"),
        )
        keys = lineage(c, sid)
        mine = [
            x
            for x in read()["exams"]
            if x["setup"] == sid and x["simulation"] == c["id"]
        ]
        was = spent(keys, a, z)
        latest = len(
            s["check"]["locks"]
        )  # the exam belongs to the newest locked version: an older one's is its record
        now = [x for x in mine if x.get("version") == latest]
        last = now[-1] if now else None
        with _lock:
            job = dict(_jobs.get(last["id"]) or {}) if last else {}
        s["exam"] = {
            "from": a,
            "to": z,
            "state": job.get("state")
            or (
                "taken"
                if last and last["result"]
                else "open"
                if not last
                else "stopped"  # cut off before its result: the same exam runs again on its months
            ),
            "detail": job.get("detail"),
            "result": last["result"] if last else None,
            "version": last["version"] if last else None,
            "refused": _refused(was)
            if was
            else (
                "No exam months are left before the days you watched live."
                if z <= a
                else None
            ),
            "earlier": [
                {
                    "version": x["version"],
                    "from": x["from"],
                    "to": x["to"],
                    "result": x["result"],
                }
                for x in mine
                if x.get("version") != latest and x.get("result")
            ],
        }
    return v
