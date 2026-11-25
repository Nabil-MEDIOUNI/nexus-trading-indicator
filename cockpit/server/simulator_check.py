"""The check: the system's call on a new day, sealed before he sees it, compared with his (docs/simulator-design.md, The
measures, 1. Agreement. the old plan (git 118643b9^), phase 7).

On every blind day dealt, each locked setup's latest version reads the day alone and its calls are sealed with that
version before the deal answers: the day is a fair test, the system cannot have learned from it. Once the day reaches its
end, his plans and the calls are matched one to one, by side and the nearest order moment, within the gap allowed. A call
made while his position was open is counted apart. A run again reads his finished days with the conditions of now and is
shown apart, never mixed with the sealed calls. Only sealed numbers move a setup forward. His bar for the agreement comes
before its first number. He can say the system is right on a day, and the day stops counting toward that setup.

The events are folded by `fold`, the page's part is `view` (added to How you trade's), the routes are `route`."""

import math
import threading

import simulator_conditions as K
import simulator_courses as C
import simulator_how as H

EVENTS = (
    "round.sealed",  # the calls of every locked setup on a new day, written before the deal answers
    "check.rerun",  # the conditions of now on his finished days, apart from the sealed calls
    "check.right",  # his word that the system is right on a day: it stops counting toward that setup
    "check.bar",  # his bar for the agreement, written before its first number is shown
    "check.asked",  # his request for a run again, written when it starts
)
GAP = 30  # minutes: the gap allowed until he sets it
M5 = 300000
Z = 1.96  # the 95 percent range


# ---------------------------------------------------------------- the fold


def _blank(c):
    K._blank(c)
    for k in ("reruns", "right", "check_bars"):
        c.setdefault(k, {})
    return c


def fold(c, e):
    _blank(c)
    t, d = e["type"], e["data"]
    if t == "round.sealed":
        r = (c.get("rounds") or {}).get(d.get("round"))
        if r is not None and "sealed" not in r and isinstance(d.get("calls"), list):
            r["sealed"] = d["calls"]  # once a day: a seal never changes
        return c
    if c["status"] != "locked":
        return c
    if t == "check.rerun":
        if d.get("setup") in c["setups"] and isinstance(d.get("days"), dict):
            c["reruns"][d["setup"]] = {**d, "at": e["berlin"]}
    elif t == "check.right":
        s, r = d.get("setup"), d.get("round")
        if s in c["setups"] and r in (c.get("rounds") or {}):
            c["right"].setdefault(s, {})[r] = e["berlin"]
    elif t == "check.bar":
        s = d.get("setup")
        vals = (d.get("trades"), d.get("passes"))
        gap = d.get("gap", GAP)
        if (
            s in c["setups"]
            and all(
                isinstance(v, (int, float))
                and not isinstance(v, bool)
                and 0 <= v <= 100
                for v in vals
            )
            and isinstance(gap, int)
            and not isinstance(gap, bool)
            and 1 <= gap <= 720
        ):
            c["check_bars"].setdefault(s, []).append(
                {"trades": vals[0], "passes": vals[1], "gap": gap, "at": e["berlin"]}
            )
    return c


# ---------------------------------------------------------------- the seal


def locked(c, before=None):
    """Each setup's latest locked version, of the locks written before the event `before` when it is given: [{setup,
    version, fingerprint, conditions}]."""
    out = []
    for sid, locks in sorted((c.get("locks") or {}).items()):
        s = c["setups"].get(sid)
        locks = [x for x in locks if before is None or x["n"] < before]
        if locks and s and s["status"] == "named":
            x = locks[-1]
            out.append(
                {
                    "setup": sid,
                    "version": x["version"],
                    "fingerprint": x["fingerprint"],
                    "conditions": x["conditions"],
                }
            )
    return out


def window(r):
    """The day the reader reads: from its start to the close after its last minute."""
    return {
        "coin": r["coin"],
        "from": r["start"],
        "to": math.ceil((r["end"] + 60000) / M5) * M5,
    }


def seal(cid, rid):
    """Write the day's sealed calls. Called by the deal under the course's hold, right after the day is dealt, so the day
    is never served before its seal. Nothing is written when no setup is locked."""
    c = _blank(C.course(cid))
    ls = locked(c, before=int(rid[1:]))  # the versions locked when the day was dealt
    if not ls:
        return
    r = c["rounds"][rid]
    got = K.reader(
        {"do": "calls", "setups": [x["conditions"] for x in ls], "days": [window(r)]},
        timeout=600,
    )["days"][0]
    C._write(
        cid,
        f"{C.SERVER_KEY}seal|{rid}",
        "round.sealed",
        {
            "round": rid,
            "calls": [
                {
                    **{k: x[k] for k in ("setup", "version", "fingerprint")},
                    "events": got[i],
                }
                for i, x in enumerate(ls)
            ],
        },
    )


def needs_seal(c, rid):
    """True when the day was dealt after a lock and has no seal yet (a seal that failed at the deal): it is sealed before
    its chart is served. A day dealt before any lock has no seal and never counts."""
    return (
        "sealed" not in c["rounds"][rid]
        and c["rounds"][rid].get("status") in (None, "open")
        and bool(locked(_blank(c), before=int(rid[1:])))
    )


# ---------------------------------------------------------------- matching and the measures


def _order(p):
    return p["at"]  # when he placed it: a change of the plan later never moves it


def _open_at(r, t):
    """His position was open at t: filled and not closed by then."""
    for p in r.get("positions") or []:
        f = p.get("filled_at")
        z = (p.get("closed") or {}).get("closed_at")
        if f is not None and f <= t and (z is None or t < z):
            return True
    return False


def wilson(k, n):
    """The 95 percent range of a share k of n, in percent: (low, high). 18 of 20 gives about 70 to 97."""
    if not n:
        return None
    p = k / n
    d = 1 + Z * Z / n
    mid = (p + Z * Z / (2 * n)) / d
    half = Z * math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / d
    return [round(100 * max(0.0, mid - half)), round(100 * min(1.0, mid + half))]


def kappa(a, b, c_, d):
    """The share of days on which he and the system agree, chance taken out (Cohen's kappa): a both traded, b only he,
    c_ only the system, d neither."""
    n = a + b + c_ + d
    if not n:
        return None
    po = (a + d) / n
    pe = ((a + b) * (a + c_) + (c_ + d) * (b + d)) / (n * n)
    return None if pe >= 1 else round((po - pe) / (1 - pe), 2)


def day_of(c, sid, r, events, gap, side):
    """One day of a setup against its calls: (his plans, matched pairs, calls on its own, calls while his position was
    open, the plans the calls cancelled). `side`: the side of the version that made the calls."""
    plans = [
        p
        for p in r.get("positions") or []
        if p.get("setup") == sid and p.get("submitted")
    ]
    forms = [e for e in events if e["kind"] == "forming" and not e.get("again")]
    apart = [
        e
        for e in forms
        if _open_at(r, e["t"])
        and not any(abs(_order(p) - e["t"]) <= gap and p["side"] == side for p in plans)
    ]
    calls = [e for e in forms if e not in apart]
    pairs, used = [], set()
    for p, e, dt in sorted(
        (
            (p, e, abs(_order(p) - e["t"]))
            for p in plans
            for e in calls
            if p["side"] == side
        ),
        key=lambda x: x[2],
    ):
        if dt <= gap and id(p) not in used and id(e) not in used:
            used |= {id(p), id(e)}
            pairs.append((p, e, dt))
    cancels = {e["plan"] for e in events if e["kind"] == "cancel"}
    return plans, pairs, [e for e in calls if id(e) not in used], apart, cancels


def side_of(c, sid, version):
    """The side of a setup's locked version."""
    x = next(
        (y for y in (c.get("locks") or {}).get(sid) or [] if y["version"] == version),
        None,
    )
    return (x or {}).get("conditions", {}).get("side") or c["setups"][sid].get("side")


def differs(c, sid, r, events, gap, side):
    """He and the system did not do the same on the day: a plan of his it did not find, or a call he did not take."""
    plans, pairs, rest, _, _ = day_of(c, sid, r, events, gap, side)
    return len(pairs) < len(plans) or bool(rest)


def counted(r):
    """A day counts once he ended it at its end: a day ended early never counts."""
    return r.get("status") == "done" and r.get("moment", 0) >= r.get("end", 0)


def measures(c, sid, days, gap_min, side):
    """The agreement over days: [(round, events)], with the gap of his bar and the side of the version."""
    gap = gap_min * 60000
    t = {
        "plans": 0,
        "found": 0,
        "passes": 0,
        "alone": 0,
        "same_cancel": 0,
        "pairs": 0,
        "apart": 0,
        "extra": 0,
        "days": 0,
    }
    a = b = c_ = d = 0
    gaps = []
    for r, events in days:
        plans, pairs, rest, apart, cancels = day_of(c, sid, r, events, gap, side)
        traded, called = bool(plans), bool(pairs or rest)
        if not plans and not r.get("pass"):
            continue  # a day of his other setups says nothing of this one
        t["days"] += 1
        t["apart"] += len(apart)
        if r.get("pass"):
            t["passes"] += 1
            t["alone"] += 0 if called else 1
        t["plans"] += len(plans)
        t["found"] += len(pairs)
        t["extra"] += len(rest)
        for p, e, dt in pairs:
            t["pairs"] += 1
            his = (p.get("closed") or {}).get("exit") == "cancelled"
            t["same_cancel"] += 1 if his == (e["plan"] in cancels) else 0
            gaps.append(round(dt / 60000))
        a += traded and called
        b += traded and not called
        c_ += (not traded) and called
        d += (not traded) and not called
    gaps.sort()
    return {
        "days": t["days"],
        "trades": {
            "found": t["found"],
            "of": t["plans"],
            "range": wilson(t["found"], t["plans"]),
        },
        "passes": {
            "alone": t["alone"],
            "of": t["passes"],
            "range": wilson(t["alone"], t["passes"]),
        },
        "forming": {
            "same": t["same_cancel"],
            "of": t["pairs"],
            "range": wilson(t["same_cancel"], t["pairs"]),
        },
        "beyond_chance": kappa(a, b, c_, d),
        "apart": t["apart"],
        "extra": t["extra"],
        "gaps": {
            "median": gaps[len(gaps) // 2] if gaps else None,
            "most": gaps[-1] if gaps else None,
            "n": len(gaps),
        },
    }


# ---------------------------------------------------------------- what the page is given


def view(c, v):
    """The check's part of each locked setup in How you trade's view v: sealed by version, the run again apart."""
    _blank(c)
    for s in v["setups"]:
        if s["status"] != "named" or not s.get("check") or not s["check"]["locks"]:
            continue
        sid = s["id"]
        bars = c["check_bars"].get(sid) or []
        right = c["right"].get(sid) or {}
        by_version = {}
        for rid, r in (c.get("rounds") or {}).items():
            if not counted(r) or rid in right:
                continue
            for x in r.get("sealed") or []:
                if x["setup"] == sid:
                    by_version.setdefault(x["version"], []).append((r, x["events"]))
        latest = s["check"]["locks"][-1]["version"]
        rr = c["reruns"].get(sid)
        rerun_days = [
            (c["rounds"][rid], ev)
            for rid, ev in (rr or {}).get("days", {}).items()
            if rid in c["rounds"] and counted(c["rounds"][rid]) and rid not in right
        ]
        with K._jobs_lock:
            job = dict(K._jobs.get((c["id"], sid, "rerun")) or {})
        shown = bool(bars)  # no number before his bar
        gap = bars[-1]["gap"] if bars else GAP
        s["agreement"] = {
            "bar": bars[-1] if bars else None,
            "bars_earlier": bars[:-1],
            "sealed": {
                str(ver): measures(c, sid, days, gap, side_of(c, sid, ver))
                for ver, days in sorted(by_version.items())
            }
            if shown
            else None,
            "latest": latest,
            "rerun": (
                {
                    "version": rr["version"],
                    "at": rr["at"],
                    **measures(c, sid, rerun_days, gap, side_of(c, sid, rr["version"])),
                }
                if rr
                else None
            )
            if shown
            else None,
            "right": sorted(right),
            "job": job or None,
        }
    return v


def day(c, rid):
    """A finished day's sealed calls, for its page: [{setup, name, version, events}], once the day is done. The calls of a
    day still being traded are never shown."""
    _blank(c)
    r = c["rounds"][rid]
    if r.get("status") != "done":
        return None
    out = []
    for x in r.get("sealed") or []:
        s = c["setups"].get(x["setup"]) or {}
        bars = c["check_bars"].get(x["setup"]) or []
        gap = (bars[-1]["gap"] if bars else GAP) * 60000
        out.append(
            {
                "setup": x["setup"],
                "name": s.get("name"),
                "version": x["version"],
                # moments only: a price of the day never leaves the server
                "events": [
                    {
                        k: e[k]
                        for k in ("kind", "t", "known", "plan", "why", "again")
                        if k in e
                    }
                    for e in x["events"]
                ],
                "right": rid in (c["right"].get(x["setup"]) or {}),
                "counted": counted(r),
                "differs": differs(
                    c,
                    x["setup"],
                    r,
                    x["events"],
                    gap,
                    side_of(c, x["setup"], x["version"]),
                ),
            }
        )
    return out


# ---------------------------------------------------------------- the routes


def _rerun(cid, sid, version, conditions, rids, key):
    job = (cid, sid, "rerun")
    try:
        c = _blank(C.course(cid))
        wins = [window(c["rounds"][rid]) for rid in rids]
        got = (
            K.reader(
                {"do": "calls", "setups": [conditions], "days": wins}, timeout=3600
            )["days"]
            if wins
            else []
        )
        with C.LOG.hold(cid):
            if C.course(cid)["status"] != "locked":
                return
            C._write(
                cid,
                f"{C.SERVER_KEY}rerun|{key}",
                "check.rerun",
                {
                    "setup": sid,
                    "version": version,
                    "days": {rid: got[i][0] for i, rid in enumerate(rids)},
                },
            )
    except Exception as e:  # noqa: BLE001 - the job says it failed, the page offers it again
        with K._jobs_lock:
            K._jobs[job] = {
                "state": "failed",
                "detail": str(getattr(e, "detail", e))[:300],
            }
        return
    finally:
        with K._jobs_lock:
            if (K._jobs.get(job) or {}).get("state") == "running":
                K._jobs.pop(job, None)


def route(method, cid, rest, headers, read_body):
    """/setups/<id>/rerun, /setups/<id>/right {round}, /setups/<id>/agreement {trades, passes, gap}."""
    key = C._need_key(headers)
    body = C._body(read_body)
    c = _blank(C.course(cid))
    if c["status"] != "locked":
        raise C._not_playing("changes its check")
    if method != "POST":
        raise C.Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "This address does not take that request.",
        )
    if len(rest) != 3 or rest[0] != "setups" or rest[1] not in c["setups"]:
        raise C.Problem(404, "not-found", "Not found", "No such address in the API.")
    sid, what = rest[1], rest[2]
    if c["setups"][sid]["status"] != "named" or not (c.get("locks") or {}).get(sid):
        raise C.Problem(
            409,
            "setup-not-locked",
            "Not locked",
            "A setup is checked against your days once it is locked.",
        )
    if what == "agreement":
        vals = (body.get("trades"), body.get("passes"))
        gap = body.get("gap", GAP)
        if not all(
            isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= 100
            for v in vals
        ):
            H._bad(
                "/trades",
                "two shares in percent, 0 to 100: of his trades it finds, of his passes it leaves alone",
            )
        if not isinstance(gap, int) or isinstance(gap, bool) or not 1 <= gap <= 720:
            H._bad("/gap", "the gap allowed, a whole number of minutes, 1 to 720")
        with C.LOG.hold(cid):
            # the gap is part of his bar: the numbers he reads change only by a new bar, the old one kept with its date
            H._write_once(
                cid,
                key,
                "check.bar",
                {"setup": sid, "trades": vals[0], "passes": vals[1], "gap": gap},
            )
            return 200, {}, H.view(_blank(C.course(cid)))
    if what == "right":
        rid = body.get("round")
        if (
            not isinstance(rid, str)
            or rid not in c["rounds"]
            or not counted(c["rounds"][rid])
        ):
            H._bad("/round", "a day he ended at its end")
        # his word is for a day where they differ: he traded this setup and it made no call, or it called and he did not
        r = c["rounds"][rid]
        sealed = next((x for x in r.get("sealed") or [] if x["setup"] == sid), None)
        bars = c["check_bars"].get(sid) or []
        gap = (bars[-1]["gap"] if bars else GAP) * 60000
        if not sealed or not differs(
            c, sid, r, sealed["events"], gap, side_of(c, sid, sealed["version"])
        ):
            raise C.Problem(
                409,
                "they-agree",
                "Nothing to say",
                "On this day you and the system did the same.",
            )
        with C.LOG.hold(cid):
            H._write_once(cid, key, "check.right", {"setup": sid, "round": rid})
            return 200, {}, H.view(_blank(C.course(cid)))
    if what == "rerun":
        with C.LOG.hold(
            cid
        ):  # a retry of its key answers as it did, even while the first one starts
            if C.LOG.key_used(cid, key):
                return (
                    200,
                    {"Idempotent-Replayed": "true"},
                    H.view(_blank(C.course(cid))),
                )
        x = next(y for y in locked(c) if y["setup"] == sid)
        rids = sorted(
            (rid for rid, r in c["rounds"].items() if counted(r)),
            key=lambda z: int(z[1:]),
        )
        job = (cid, sid, "rerun")
        with K._jobs_lock:
            if (K._jobs.get(job) or {}).get("state") == "running":
                raise C.Problem(409, "rerun-running", "It runs", "Wait for it to end.")
            K._jobs[job] = {"state": "running", "of": len(rids)}
        with C.LOG.hold(cid):
            C._write(cid, key, "check.asked", {"setup": sid, "version": x["version"]})
        threading.Thread(
            target=_rerun,
            args=(cid, sid, x["version"], x["conditions"], rids, key),
            daemon=True,
            name=f"rerun-{sid}",
        ).start()
        return 202, {}, H.view(_blank(C.course(cid)))
    raise C.Problem(404, "not-found", "Not found", "No such address in the API.")
