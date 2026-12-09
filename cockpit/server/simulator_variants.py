"""Against small changes (docs/simulator-design.md, The backtest, step by step, 5. the old plan (git 118643b9^), phase 9).

Each number of a locked setup's conditions moved one step up and one step down: an offset in percent by 0.05, a target
in R by 0.25, a wait by a tenth (one close at least), a time by a tenth, a compared number by a tenth. Each variant is
backtested like its setup, on the same markets and days, and each is a try. An edge that lives on one exact value is luck:
the page shows each variant's numbers beside the setup's own.

The route is `route` (/setups/<id>/variants), the page's part `view`, the run a job of runs one after another."""

import copy
import json
import os
import subprocess
import threading

import node_path
import simulator_courses as C
import simulator_how as H
import simulator_scout as B

EVENTS = ("variants.asked",)
_jobs = {}  # (simulation, setup) -> { state, done, of, detail }
_lock = threading.Lock()


def _steps(v, kind):
    if kind == "pct":
        # a step never takes an offset across zero: below the level is not the same idea as above it
        return [
            x for x in (round(v - 0.05, 6), round(v + 0.05, 6)) if v == 0 or x * v > 0
        ]
    if kind == "r":
        return [x for x in (round(v - 0.25, 6), round(v + 0.25, 6)) if x > 0]
    if kind == "wait":
        d = max(1, round(v / 10))
        return [x for x in (v - d, v + d) if x > 0]
    d = abs(v) / 10 or 1  # a time or a compared number: a tenth of it
    return [v - d, v + d]


def variants(conditions):
    """[(what moved, its conditions)]: every number of the conditions one step down and one step up."""
    out = []

    def walk(x, path):
        if isinstance(x, dict):
            for k, v in x.items():
                if isinstance(v, (int, float)) and not isinstance(v, bool):
                    kind = (
                        "pct"
                        if k == "pct"
                        else "r"
                        if k == "r"
                        else "wait"
                        if k == "wait"
                        else "within"
                        if k == "within"
                        else "than"
                        if k == "than"
                        else None
                    )
                    if kind:
                        yield path + [k], v, kind
                else:
                    yield from walk(v, path + [k])
        elif isinstance(x, list):
            for i, v in enumerate(x):
                yield from walk(v, path + [i])

    for p, v, kind in walk(conditions, []):
        for w in _steps(v, kind):
            c = copy.deepcopy(conditions)
            node = c
            for k in p[:-1]:
                node = node[k]
            node[p[-1]] = w
            out.append(
                {
                    "what": ".".join(str(k) for k in p),
                    "from": v,
                    "to": w,
                    "conditions": c,
                }
            )
    return out


def _run_all(cid, sid, runs, sp):
    key = (cid, sid)
    try:
        for i, x in enumerate(runs):
            out = os.path.join(B.home(), x["run"])
            if not os.path.exists(os.path.join(out, "done")):
                os.makedirs(out, exist_ok=True)
                job = {
                    "setup": x["conditions"],
                    "markets": [
                        {"coin": k, "from": a, "to": z}
                        for k, (a, z) in sorted(sp.items())
                    ],
                    "sets": 1,
                    "seed": B.seed_of(x["run"]),
                    "budget": 1000,
                    "out": out,
                }
                p = subprocess.run(
                    [node_path.node(), "--no-warnings", B.RUN],
                    input=json.dumps(job),
                    capture_output=True,
                    text=True,
                    timeout=6 * 3600,
                )
                if p.returncode != 0:
                    raise RuntimeError((p.stderr or "")[-300:])
                B.finish(out)
            with _lock:
                _jobs[key]["done"] = i + 1
        with _lock:
            _jobs.pop(key, None)
    except Exception as e:  # noqa: BLE001 - the job says it failed, the page offers it again
        with _lock:
            _jobs[key] = {"state": "failed", "detail": str(e)[:300]}


def route(method, cid, rest, headers, read_body):
    """POST /setups/<id>/variants: every variant of the latest locked version backtested, after the setup's own."""
    import simulator_check as X

    key = C._need_key(headers)
    C._body(read_body)
    c = B._blank(C.course(cid))
    if c["status"] != "locked":
        raise C._not_playing("runs the variants")
    sid = rest[1]
    lk = next((y for y in X.locked(c) if y["setup"] == sid), None)
    if not lk:
        raise C.Problem(
            409,
            "setup-not-locked",
            "Not locked",
            "Only a locked setup is moved a step.",
        )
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
            "Its variants run once the backtest of this version is done.",
        )
    with C.LOG.hold(cid):
        if C.LOG.key_used(cid, key):
            return 200, {"Idempotent-Replayed": "true"}, H.view(B._blank(C.course(cid)))
    locked_on = ((c.get("locks") or {}).get(sid) or [{}])[-1].get("at", "")[:10]
    sp, _ = B.span(c, locked_on)
    st = asked["stamp"]
    import simulator_conditions as K

    runs = []
    for x in variants(lk["conditions"]):
        fp = K.fingerprint(c, x["conditions"])
        runs.append({**x, "fingerprint": fp, "run": B.run_id(fp, st)})
    with _lock:
        if (_jobs.get((cid, sid)) or {}).get("state") == "running":
            raise C.Problem(
                409, "variants-running", "They run", "Wait for them to end."
            )
        _jobs[(cid, sid)] = {"state": "running", "done": 0, "of": len(runs)}
    with C.LOG.hold(cid):
        C._write(
            cid,
            key,
            "variants.asked",
            {
                "setup": sid,
                "version": lk["version"],
                "runs": [
                    {k: v for k, v in x.items() if k != "conditions"} for x in runs
                ],
            },
        )
    threading.Thread(
        target=_run_all, args=(cid, sid, runs, sp), daemon=True, name=f"variants-{sid}"
    ).start()
    return 202, {}, H.view(B._blank(C.course(cid)))


def fold(c, e):
    c.setdefault("variants", {})
    d = e["data"]
    if (
        e["type"] == "variants.asked"
        and c["status"] == "locked"
        and isinstance(d.get("runs"), list)
    ):
        c["variants"][d.get("setup")] = {**d, "at": e["berlin"]}
    return c


def tries_of(c, sid):
    """The fingerprints of a setup that produced a number: its counts, its backtests and its variants. A try is one
    fingerprint, the same one twice is one try."""
    fps = {x["fingerprint"] for x in (c.get("counts") or {}).get(sid) or []}
    fps |= {f for f in (c.get("scout_asked_all") or {}).get(sid) or [] if f}
    fps |= {  # a variant is a try once it gave a number, never when it was only asked
        x["fingerprint"]
        for x in ((c.get("variants") or {}).get(sid) or {}).get("runs") or []
        if os.path.exists(os.path.join(B.home(), x["run"], "done"))
    }
    for mid, m in c["setups"].items():  # a setup merged into it brings its tries along
        if m.get("status") == "merged" and m.get("into") == sid:
            fps |= tries_of(c, mid)
    return fps


def view(c, v):
    c.setdefault("variants", {})
    # the tries of each setup, and of each family: every setup ever under it, so the sum never falls
    for s in v["setups"]:
        if s["status"] in ("named", "merged"):
            own = tries_of(c, s["id"])
            fam = c["setups"][s["id"]].get("family")
            fam_total = None
            if fam:  # the family it is in now: every setup ever under that family, so its sum never falls
                under = {
                    sid
                    for sid, x in c["setups"].items()
                    if fam in (x.get("families_ever") or [])
                }
                fam_total = len(set().union(*(tries_of(c, x) for x in under)))
            s["tries"] = {"setup": len(own), "family": fam_total}
    for s in v["setups"]:
        asked = c["variants"].get(s["id"])
        if not asked:
            continue
        with _lock:
            job = dict(_jobs.get((c["id"], s["id"])) or {})
        rows = []
        for x in asked["runs"]:
            rep = (
                B.report(c, s["id"], x["run"], asked["version"])
                if os.path.exists(os.path.join(B.home(), x["run"], "done"))
                else None
            )
            rows.append(
                {
                    "what": x["what"],
                    "from": x["from"],
                    "to": x["to"],
                    "fingerprint": x["fingerprint"],
                    "whole": rep["whole"] if rep else None,
                }
            )
        latest = len((s.get("check") or {}).get("locks") or [])
        ended = all(
            os.path.exists(os.path.join(B.home(), x["run"], "done"))
            for x in asked["runs"]
        )
        s["variants"] = {
            "version": asked["version"],
            "out_of_date": asked["version"]
            != latest,  # a newer version is locked: its own variants are asked anew
            "rows": rows,
            "state": job.get("state") or ("done" if ended else "stopped"),
            "done": job.get("done"),
            "of": job.get("of"),
            "detail": job.get("detail"),
        }
    return v
