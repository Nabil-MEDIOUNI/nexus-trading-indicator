"""The exam (docs/simulator-design.md, Validation, in order: the exam's 12 months, and one exam ledger for the trader.
docs/simulator-plan.md, phase 9).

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

import simulator_courses as C
import simulator_how as H
import simulator_rounds as S
import simulator_scout as B
import readable_days

EVENTS = (
    "exam.asked",
)  # his request for the exam of a version: the ledger holds its months and result
_lock = threading.Lock()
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
    try:
        with open(path(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"exams": []}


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
    """The exam's two dates: `months` back from the lock's day to it, cut where the days he watched live begin."""
    a = S.sealed_from(locked_on, months)
    z = locked_on if not watched_from or watched_from >= locked_on else watched_from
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
            ["node", "--no-warnings", B.RUN],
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
    with _lock:
        was = spent(keys, a, z)
        if was:
            raise C.Problem(
                409, "exam-taken", "The exam's months are spent", _refused(was)
            )
        entry = {
            "id": f"x{len(read()['exams']) + 1}",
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
    with C.LOG.hold(cid):
        C._write(
            cid,
            key_,
            "exam.asked",
            {"setup": sid, "version": lk["version"], "entry": entry["id"]},
        )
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
    return 202, {}, H.view(B._blank(C.course(cid)))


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
        last = mine[-1] if mine else None
        with _lock:
            job = dict(_jobs.get(last["id"]) or {}) if last else {}
        s["exam"] = {
            "from": a,
            "to": z,
            "state": job.get("state")
            or (
                "taken" if last and last["result"] else "open" if not last else "failed"
            ),
            "detail": job.get("detail"),
            "result": last["result"] if last else None,
            "version": last["version"] if last else None,
            "refused": _refused(was) if was else None,
        }
    return v
