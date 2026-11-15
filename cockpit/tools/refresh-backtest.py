"""D164, D168: the backtest run again, at the trader's button (the Improve page), and used only at the trader's word.

The setups' rules never change here. The window rolls: the research data is rebuilt for the four years ending today, every
setup of the first search (`04_setups/setups-first.json`, with the versions made from reviews) is judged again on it, the
trades of the ones that pass and of the ones running now are built from it (`05_improve/build_found.py`, the Backtest
list's own builders), the system gate keeps the most setups the whole system carries at the bar (one trade per take, one per
coin, every year), and the result is set beside the setups that run now. Nothing changes until Use it.

    python cockpit/tools/refresh-backtest.py [--post URL] [--end YYYY-MM-DD] [--skip-rebuild]   a candidate, compared
    python cockpit/tools/refresh-backtest.py --use [--post URL]                                   the candidate used

Use it applies the candidate only under the forward rule (D168): no forward winner may be lost, so a setup that would leave
while it has forward winners refuses the whole candidate, with the trades named. Then the detector and the Backtest list
switch to it; the forward trades of a setup that leaves are archived (`server.archived`), its reviews stay.

Steps and their time: the labels (every market, 3 at a time, about 35 minutes), base L and C (2 minutes), the judge (5 minutes),
the build (5 minutes), the gate (1 minute), the comparison (seconds). Everything goes to
%LOCALAPPDATA%/nexus-trading-indicator/research/refresh/: `refresh-last.json` (each step as it goes, read by the page),
`candidate.json` (the comparison), and the candidate's files in `candidate/`.
"""

import pathlib
import argparse
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.dirname(HERE)
ROOT = os.path.dirname(COCKPIT)
AUT = os.path.join(COCKPIT, "research", "autopsy")
IMP = os.path.join(AUT, "05_improve")
SET = os.path.join(COCKPIT, "setups")  # the setups the detector runs
sys.path.insert(0, os.path.join(COCKPIT, "server"))
import data_home  # noqa: E402

LOCAL = data_home.data_home("research")
OUT = os.path.join(LOCAL, "refresh")
CAND = os.path.join(OUT, "candidate")
sys.path.insert(0, IMP)
import system_gate as G  # noqa: E402

STEPS = ["tables", "rebuild", "judge", "candidates", "build", "gate", "compare"]


def run(cmd, env=None, timeout=3 * 3600):
    t0 = time.time()
    r = subprocess.run(
        cmd,
        cwd=ROOT,
        env={**os.environ, **(env or {})},
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    if r.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd)} failed: {(r.stderr or r.stdout)[-600:]}")
    return r.stdout, round(time.time() - t0)


sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)
import markets  # noqa: E402

COINS = list(markets.COINS)  # every market of engine/markets.js


def rebuild(end):
    """The research data rebuilt for the four years ending `end`, the steps of 05_improve/rebuild.sh run from here (D168: the
    server runs this script, and there `bash` is Windows' WSL, not Git Bash: the first run from the button failed on it).
    The labels two coins at a time (the computer runs the trader's server beside it), then base L from them and base C."""
    from concurrent.futures import ThreadPoolExecutor

    v3, a3 = (
        os.path.join(LOCAL, "session-edge2", "v3"),
        os.path.join(LOCAL, "autopsy-v3"),
    )
    os.makedirs(v3, exist_ok=True)
    os.makedirs(a3, exist_ok=True)
    env = {"LABEL_TO": end, "AUTOPSY_END": end}
    label = os.path.join(COCKPIT, "research", "session-edge2", "label.js")
    t0 = time.time()
    with ThreadPoolExecutor(2) as ex:
        list(
            ex.map(
                lambda c: run(["node", "--no-warnings", label, c, v3], env=env), COINS
            )
        )
    t1 = time.time()
    run(
        [
            "node",
            "--no-warnings",
            "--max-old-space-size=6000",
            os.path.join(AUT, "02_base", "base_l.js"),
        ],
        env={**env, "ROWS2_DIR": v3, "AUTOPSY_OUT": a3},
    )
    run(
        [
            "node",
            "--no-warnings",
            "--max-old-space-size=6000",
            os.path.join(AUT, "02_base", "base_c.js"),
        ],
        env={**env, "AUTOPSY_OUT": a3},
    )
    return {
        "coins": len(COINS),
        "labels": round(t1 - t0),
        "bases": round(time.time() - t1),
    }


TABLES = [
    "5m",
    "15m",
    "1h",
    "4h",
]  # the timeframes base L and base C read their entry facts from (B.read)


def tables():
    """D169: the master dataset (research/edge/00_master_dataset/build.js) built again to today, in full: base L and base C
    read their entry facts from it, and it had been built once on 2026-10-17, so every row after that day was read from the
    17th's last row. A part computed from a later start cannot reproduce it (equal highs and lows and the higher order blocks
    stay valid since 2017: the warm-up test failed on 2 to 4 of the 127 columns even with three years before it), so it is
    built whole, one coin and timeframe per process (the builder's own advice for the memory)."""
    build = os.path.join(COCKPIT, "research", "edge", "00_master_dataset", "build.js")
    out_dir = os.path.join(LOCAL, "edge", "v1")
    today = (
        int(time.time() * 1000) // 86400000 * 86400000
    )  # build.js builds to the start of today (UTC)
    t0, built = time.time(), 0
    for coin in COINS:
        for tf in TABLES:
            try:  # a table already built to today is not built again (a second run on one day)
                with open(
                    os.path.join(out_dir, f"{coin}-{tf}.json"), encoding="utf-8"
                ) as f:
                    if json.load(f).get("to", 0) >= today:
                        continue
            except (OSError, ValueError):
                pass
            built += 1
            run(
                ["node", "--no-warnings", "--max-old-space-size=4000", build, coin, tf],
                timeout=3600,
            )
    return {
        "coins": len(COINS),
        "timeframes": TABLES,
        "built": built,
        "seconds": round(time.time() - t0),
    }


def get(url):
    return json.load(urllib.request.urlopen(url, timeout=120))


def forward_trades(post):
    """The forward test's closed trades of the setups (the detector's rows by their setup key, D164)."""
    out = []
    for f in get(post + "/api/lab/findings?live=1")["findings"]:
        parts = str(f.get("id") or "").split("|")
        r = f.get("result") or {}
        if (
            len(parts) > 4
            and parts[2] == "autopsy"
            and not f.get(
                "folded"
            )  # D176: a second reading of a take is no trade of the system
            and r.get("exit")
            and isinstance(r.get("R"), (int, float))
        ):
            out.append(
                {
                    "id": f["id"],
                    "key": parts[3].lower(),
                    "coin": f["coin"],
                    "setup": str(f.get("setup") or "").split(", ")[0],
                    "orderAt": f["orderAt"],
                    "R": r["R"],
                }
            )
    return out


def leaving(post, dropped):
    """The forward trades of the setups that would leave: the rule refuses the candidate while a winner is among them."""
    fw = [t for t in forward_trades(post) if t["key"] in dropped]
    return {
        "winners": [t for t in fw if t["R"] > 0],
        "losers": [t for t in fw if t["R"] <= 0],
    }


def system_summary(j):
    return {
        "n": j["n"],
        "win": j["win"],
        "years": [w for _, w in j["years"]],
        "ok": j["ok"],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--post", default="http://127.0.0.1:1111")
    ap.add_argument(
        "--end", default=dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    )
    # D169, the trader: "I want to follow my rules": the bar is the criteria's 60 percent (00_rules.md 1 and 4); the 62 of D164
    # was a margin added on top, never a criterion
    ap.add_argument("--bar", default="0.60")
    ap.add_argument("--skip-rebuild", action="store_true")
    ap.add_argument("--use", action="store_true")
    # D171, the trader on 2026-10-21: the honest system over the forward rule (the 91 failed the criteria once the look ahead of
    # D170 was gone): --trader-choice uses a candidate that meets the criteria although forward winners leave with their setups
    # (their trades are archived, never deleted). The criteria still hold: a candidate under the bar is never used.
    ap.add_argument("--trader-choice", action="store_true")
    # D173 (19.7): the second search's setups joined to the pool (judged, built and gated with the others)
    ap.add_argument("--extra-pool", default=None)
    ap.add_argument(
        "--dry", action="store_true"
    )  # D168: every run is a candidate now; kept for the old calls
    a = ap.parse_args()
    os.makedirs(CAND, exist_ok=True)
    log = {
        "startedAt": int(time.time() * 1000),
        "end": a.end,
        "bar": a.bar,
        "mode": "use" if a.use else "candidate",
        "steps": [],
        "plan": ["apply", "records", "import"]
        if a.use
        else [s for s in STEPS if not (s in ("tables", "rebuild") and a.skip_rebuild)],
    }

    def write():
        pathlib.Path(os.path.join(OUT, "refresh-last.json")).write_text(
            json.dumps(log, indent=1), encoding="utf-8"
        )

    def step(name, fn):
        t0 = time.time()
        log["step"] = name
        write()
        try:
            got = fn()
            log["steps"].append(
                {
                    "step": name,
                    "ok": True,
                    "seconds": round(time.time() - t0),
                    **(got or {}),
                }
            )
            print(
                f"{name}: ok, {round(time.time() - t0)} s {json.dumps(got or {})[:200]}",
                flush=True,
            )
        except Exception as e:  # noqa: BLE001 - the log says which step, the rest does not run
            log["steps"].append(
                {
                    "step": name,
                    "ok": False,
                    "seconds": round(time.time() - t0),
                    "error": str(e)[-600:],
                }
            )
            log["failed"] = name
            print(f"{name}: FAILED {str(e)[-300:]}", flush=True)
            raise
        finally:
            write()

    # 2026-10-25: the first search's setups left with the broken levels, so this rebuild has nothing to judge again. It says so
    # in one sentence instead of failing in the middle. The families' trades are rebuilt with 04_setups/found_l.js.
    def check_wired():
        first = os.path.join(SET, "setups-first.json")
        if not os.path.exists(first):
            raise NotWired(
                "The backtest rebuild is not wired to the families of 25 October 2026 yet: "
                "the setups file it judges again (04_setups/setups-first.json) left with the old "
                "setups. The families' trades are rebuilt with research/autopsy/04_setups/found_l.js."
            )

    try:
        step("wired", check_wired)
        if a.use:
            use(a, step, log)
        else:
            candidate(a, step, log)
    except NotWired as e:
        print(str(e), file=sys.stderr, flush=True)
        log["step"] = None
        log["endedAt"] = int(time.time() * 1000)
        write()
        sys.exit(1)
    finally:
        log["step"] = None
        log["endedAt"] = int(time.time() * 1000)
        write()
    print(json.dumps({k: v for k, v in log.items() if k != "steps"}))


class NotWired(RuntimeError):
    """The rebuild cannot run on this repo: its input is gone."""


MARGIN = 0.005  # D174: the gate's margin over the criteria's bar


def candidate(a, step, log):
    # D174: the third search's base (a superset of autopsy-v3, the new pairs added) when AUTOPSY_DATA_DIR names it
    data_env = {
        "AUTOPSY_DATA": os.environ.get("AUTOPSY_DATA_DIR")
        or os.path.join(LOCAL, "autopsy-v3")
    }
    pool_s = os.path.join(CAND, "pool-setups.json")
    vs = {"setups": [], "trades": []}
    try:
        vs = json.loads(
            pathlib.Path(os.path.join(SET, "versions.json")).read_text(encoding="utf-8")
        )
    except (OSError, ValueError):
        pass
    first = json.loads(
        pathlib.Path(os.path.join(SET, "setups-first.json")).read_text(encoding="utf-8")
    )
    current = json.loads(
        pathlib.Path(os.path.join(SET, "setups.json")).read_text(encoding="utf-8")
    )["setups"]
    extra = (
        json.loads(pathlib.Path(a.extra_pool).read_text(encoding="utf-8"))["setups"]
        if a.extra_pool
        else []
    )
    pool = {s["key"]: s for s in first["setups"] + vs.get("setups", []) + extra}
    for s in current:  # a running setup is always judged and built, so the comparison reads it on the same trades
        pool.setdefault(s["key"], s)
    pathlib.Path(pool_s).write_text(
        json.dumps({"setups": list(pool.values())}), encoding="utf-8"
    )

    if not a.skip_rebuild:
        step("tables", tables)
        step("rebuild", lambda: rebuild(a.end))
    fresh = os.path.join(CAND, "rejudge.json")

    def judge():
        run(
            [
                sys.executable,
                os.path.join(IMP, "rejudge.py"),
                "--setups",
                pool_s,
                "--out",
                fresh,
            ],
            env=data_env,
        )
        d = json.loads(pathlib.Path(fresh).read_text(encoding="utf-8"))
        return {"setups": d["summary"]["setups"], "passing": d["summary"]["passing"]}

    step("judge", judge)
    cand = os.path.join(CAND, "setups-candidates.json")
    union = os.path.join(CAND, "setups-built.json")

    def candidates():
        d = json.loads(pathlib.Path(fresh).read_text(encoding="utf-8"))
        keep, built = [], []
        for r in d["setups"]:
            s, n = dict(pool[r["key"]]), r.get("now") or {}
            if n:
                s.update(
                    n=n["n"],
                    win=n["win"],
                    avgR=n["avgR"],
                    years=n["years"],
                    groups=n["groups"],
                )
            if n.get("ok"):
                keep.append(s)
            if n.get("ok") or s["key"] in {c["key"] for c in current}:
                built.append(s)
        pathlib.Path(cand).write_text(
            json.dumps(
                {
                    "written": f"{a.end}: the setups that meet the criteria on the four years ending {a.end}",
                    "setups": keep,
                },
                indent=1,
            ),
            encoding="utf-8",
        )
        pathlib.Path(union).write_text(json.dumps({"setups": built}), encoding="utf-8")
        return {"candidates": len(keep), "built": len(built)}

    step("candidates", candidates)
    found = os.path.join(CAND, "found-built.json")
    step(
        "build",
        lambda: json.loads(
            run(
                [sys.executable, os.path.join(IMP, "build_found.py"), union, found],
                env=data_env,
            )[0]
            .strip()
            .splitlines()[-1]
        ),
    )

    def gate():
        # D174: the gate with the ranks Live picks by (05_improve/regate.py: fixed from every candidate's four years and the
        # forward test), half a point over the bar so a shift of the ranks never puts a year under it; it reads the files
        # written above (setups-candidates.json, found-built.json) and writes gate.json and family-backtest-next.json
        run(
            [
                sys.executable,
                os.path.join(IMP, "regate.py"),
                a.post,
                "--bar",
                str(round(float(a.bar) + MARGIN, 4)),
            ],
            env=data_env,
        )
        g = json.loads(
            pathlib.Path(os.path.join(CAND, "gate.json")).read_text(encoding="utf-8")
        )
        return {
            "setups": len(g["keep"]),
            "trades": g["system"]["n"],
            "win": g["system"]["win"],
        }

    step("gate", gate)

    def compare():
        g = json.loads(
            pathlib.Path(os.path.join(CAND, "gate.json")).read_text(encoding="utf-8")
        )
        built = {
            s["key"].lower(): s
            for s in json.loads(pathlib.Path(union).read_text(encoding="utf-8"))[
                "setups"
            ]
        }
        fams = {f["family"]: f for f in get(a.post + "/api/edge/families")["families"]}
        rank = lambda x: (fams.get(x["family"]) or {}).get("rank", 10**6)  # noqa: E731
        rows = []
        for f in json.loads(pathlib.Path(found).read_text(encoding="utf-8")):
            r = f.get("result") or {}
            if r.get("R") is not None:
                rows.append(
                    {
                        "coin": f["coin"],
                        "orderAt": f["orderAt"],
                        "take": (f["coin"], f.get("touchAt") or f["orderAt"]),
                        "R": r["R"],
                        "key": f["id"].split("|")[-1],
                        "family": str(f["setup"]).split(", ")[0],
                        "exitAt": r.get("at") or f["orderAt"],
                    }
                )
        end = max(x["orderAt"] for x in rows)
        now_keys = {s["key"].lower() for s in current}
        new_keys = {k.lower() for k in g["keep"]}
        now_sys = G.judge(
            G.system_of(rows, now_keys & set(built), built, rank), end, float(a.bar)
        )
        name = lambda k: (built.get(k) or {}).get("name", k)  # noqa: E731
        added, dropped = sorted(new_keys - now_keys), sorted(now_keys - new_keys)
        lv = leaving(a.post, set(dropped))
        why = []
        if not g["system"]["ok"]:
            why.append("the new system is under the bar in a year")
        if lv["winners"]:
            why.append(
                f"{len(lv['winners'])} forward winners belong to setups that would leave"
            )
        res = {
            "end": a.end,
            "at": int(time.time() * 1000),
            "bar": float(a.bar),
            "now": dict(system_summary(now_sys), setups=len(now_keys)),
            "new": dict(system_summary(g["system"]), setups=len(new_keys)),
            "added": [{"key": k, "name": name(k)} for k in added],
            "dropped": [{"key": k, "name": name(k)} for k in dropped],
            "forward": lv,
            "usable": not why,
            "why": why,
            "used": False,
        }
        pathlib.Path(os.path.join(OUT, "candidate.json")).write_text(
            json.dumps(res, indent=1), encoding="utf-8"
        )
        return {
            "usable": res["usable"],
            "added": len(added),
            "dropped": len(dropped),
            "now": res["now"]["win"],
            "new": res["new"]["win"],
        }

    step("compare", compare)


def use(a, step, log):
    path = os.path.join(OUT, "candidate.json")
    c = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    if c.get("used"):
        raise SystemExit("this candidate is already used: run the backtest again")
    # the forward test went on since the run: the rule is read again now
    lv = leaving(a.post, {d["key"] for d in c["dropped"]})
    if (lv["winners"] and not a.trader_choice) or not c["new"]["ok"]:
        c.update(
            forward=lv,
            usable=False,
            why=(
                ["the new system is under the bar in a year"]
                if not c["new"]["ok"]
                else []
            )
            + (
                [
                    f"{len(lv['winners'])} forward winners belong to setups that would leave"
                ]
                if lv["winners"]
                else []
            ),
        )
        pathlib.Path(path).write_text(json.dumps(c, indent=1), encoding="utf-8")
        log["refused"] = c["why"]
        raise SystemExit("not used: " + "; ".join(c["why"]))

    def apply():
        out, _ = run(
            [
                sys.executable,
                os.path.join(IMP, "apply_gate.py"),
                os.path.join(CAND, "gate.json"),
                "--setups",
                os.path.join(CAND, "setups-built.json"),
                "--found",
                os.path.join(CAND, "found-built.json"),
            ]
        )
        return json.loads(out.strip().splitlines()[-1])

    step("apply", apply)

    def records():
        # D174: the families' four year records beside setups.json (the rank the gate picked by), then the system's trades,
        # one per take and one per coin at a time, as the Backtest list
        shutil.copyfile(
            os.path.join(SET, "family-backtest-next.json"),
            os.path.join(SET, "family-backtest.json"),
        )
        out, _ = run([sys.executable, os.path.join(IMP, "system_trades.py"), a.post])
        return json.loads(out.strip().splitlines()[-1])

    step("records", records)
    step(
        "import",
        lambda: {
            "log": run(
                ["node", os.path.join(SET, "import_found.js"), a.post, "--keep-edge"],
                env={
                    "FOUND_FILE": os.path.join(SET, "found-system.json"),
                    "FOUND_MAX": "50000",
                },
            )[0][-200:]
        },
    )
    c.update(
        used=True,
        usedAt=int(time.time() * 1000),
        traderChoice=bool(a.trader_choice and lv["winners"]),
        forward=lv,
    )
    log["traderChoice"] = c["traderChoice"]
    pathlib.Path(path).write_text(json.dumps(c, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
